import crypto from 'node:crypto';
import { LedgerEventType, Prisma, VoucherStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../middleware/auth.js';
import { allocateFifoLots } from '../loyalty/fifo.js';
import { isPeakSeason } from '../loyalty/rules.js';
import {
  getGuestSpendableBalance,
  syncGuestExpirationsAndWarnings,
} from '../loyalty/service.js';
import {
  computeVoucherExpiresAt,
  formatAlreadyUsedVoucherMessage,
  validateVoucherIssuanceRules,
} from './rules.js';

/**
 * Expires any ACTIVE vouchers for a guest whose 10-minute validity window has elapsed
 * and refunds their allocated points back to the original non-expired point lots.
 */
export async function expireStaleVouchersForGuest(
  tx: Prisma.TransactionClient,
  guestId: string,
  now: Date
): Promise<void> {
  const staleVouchers = await tx.voucher.findMany({
    where: {
      guestId,
      status: VoucherStatus.ACTIVE,
      expiresAt: { lte: now },
    },
    include: { reward: { select: { title: true } } },
  });

  for (const v of staleVouchers) {
    const updated = await tx.voucher.updateMany({
      where: { id: v.id, status: VoucherStatus.ACTIVE },
      data: { status: VoucherStatus.EXPIRED },
    });
    if (updated.count === 0) continue;

    const allocations = Array.isArray(v.lotAllocations)
      ? (v.lotAllocations as Array<{ lotId: string; points: number }>)
      : [];

    for (const alloc of allocations) {
      if (alloc.lotId && alloc.points > 0) {
        await tx.pointLot.updateMany({
          where: { id: alloc.lotId },
          data: { remainingPoints: { increment: alloc.points } },
        });
      }
    }

    const balanceAfter = await getGuestSpendableBalance(tx, guestId, now);
    await tx.loyaltyLedger.create({
      data: {
        guestId,
        voucherId: v.id,
        eventType: LedgerEventType.VOUCHER_EXPIRE_REFUND,
        pointsDelta: v.pointsSpent,
        balanceAfter,
        note: `Expirare voucher "${v.reward.title}" (${v.code}) — puncte returnate`,
      },
    });
  }
}

function generateVoucherCode(): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `PW2-${token.slice(0, 4)}-${token.slice(4, 8)}`;
}

export async function issueVoucherForGuest(guestId: string, rewardId: string) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await expireStaleVouchersForGuest(tx, guestId, now);
    await syncGuestExpirationsAndWarnings(tx, guestId, now);

    const [reward, activeVoucherCount, spendableBalance, activeLots] = await Promise.all([
      tx.reward.findUnique({ where: { id: rewardId } }),
      tx.voucher.count({ where: { guestId, status: VoucherStatus.ACTIVE } }),
      getGuestSpendableBalance(tx, guestId, now),
      tx.pointLot.findMany({
        where: {
          guestId,
          remainingPoints: { gt: 0 },
          expiresAt: { gt: now },
          expiredProcessed: false,
        },
        orderBy: { earnedAt: 'asc' },
      }),
    ]);

    if (!reward || !reward.isActive) {
      throw new AppError(404, 'Recompensa selectată nu există sau este inactivă.');
    }

    try {
      validateVoucherIssuanceRules({
        activeVoucherCount,
        spendableBalance,
        rewardCost: reward.pointsCost,
      });
    } catch (err) {
      throw new AppError(400, (err as Error).message);
    }

    let allocations;
    try {
      allocations = allocateFifoLots(activeLots, reward.pointsCost, now);
    } catch (err) {
      throw new AppError(400, (err as Error).message);
    }

    for (const alloc of allocations) {
      await tx.pointLot.update({
        where: { id: alloc.lotId },
        data: { remainingPoints: { decrement: alloc.points } },
      });
    }

    const voucher = await tx.voucher.create({
      data: {
        code: generateVoucherCode(),
        guestId,
        rewardId: reward.id,
        pointsSpent: reward.pointsCost,
        lotAllocations: allocations as unknown as Prisma.InputJsonValue,
        status: VoucherStatus.ACTIVE,
        issuedAt: now,
        expiresAt: computeVoucherExpiresAt(now),
      },
      include: { reward: true },
    });

    const balanceAfter = await getGuestSpendableBalance(tx, guestId, now);
    await tx.loyaltyLedger.create({
      data: {
        guestId,
        voucherId: voucher.id,
        eventType: LedgerEventType.VOUCHER_REDEEM,
        pointsDelta: -reward.pointsCost,
        balanceAfter,
        note: `Generare voucher "${reward.title}" (${voucher.code})`,
      },
    });

    return { voucher, balanceAfter };
  });
}

export async function redeemVoucherAtPOS(params: {
  code: string;
  staffId: string;
  locationId: string;
}) {
  const now = new Date();
  const normalizedCode = params.code.trim().toUpperCase();

  return prisma.$transaction(async (tx) => {
    const holidays = await tx.holidayDate.findMany({ select: { date: true } });
    const holidayIsoDates = holidays.map((h) => h.date.toISOString().slice(0, 10));

    const peakCheck = isPeakSeason(now, holidayIsoDates);
    if (peakCheck.isPeak) {
      throw new AppError(400, peakCheck.reason ?? 'Sezon de vârf: voucher indisponibil.');
    }

    const voucher = await tx.voucher.findUnique({
      where: { code: normalizedCode },
      include: {
        reward: true,
        guest: { select: { id: true, name: true, phone: true } },
        usedLocation: { select: { name: true } },
      },
    });

    if (!voucher) {
      throw new AppError(404, 'Voucherul nu a fost găsit.');
    }

    if (voucher.status === VoucherStatus.USED && voucher.usedAt) {
      throw new AppError(
        409,
        formatAlreadyUsedVoucherMessage(
          voucher.usedAt,
          voucher.usedLocation?.name ?? 'altă locație'
        ),
        {
          usedAt: voucher.usedAt,
          locationName: voucher.usedLocation?.name ?? null,
        }
      );
    }

    if (voucher.status === VoucherStatus.INVALIDATED) {
      throw new AppError(
        400,
        `Voucherul a fost invalidat (${voucher.invalidatedReason ?? 'anulare tranzacție'}).`
      );
    }

    if (voucher.status === VoucherStatus.EXPIRED || voucher.expiresAt <= now) {
      throw new AppError(400, 'Voucherul a expirat și nu mai poate fi folosit.');
    }

    // Atomic conditional update prevents concurrent double-redemption (Î37)
    const updated = await tx.voucher.updateMany({
      where: {
        id: voucher.id,
        status: VoucherStatus.ACTIVE,
        expiresAt: { gt: now },
      },
      data: {
        status: VoucherStatus.USED,
        usedAt: now,
        usedLocationId: params.locationId,
        usedByStaffId: params.staffId,
      },
    });

    if (updated.count === 0) {
      const fresh = await tx.voucher.findUnique({
        where: { id: voucher.id },
        include: { usedLocation: { select: { name: true } } },
      });
      if (fresh?.usedAt) {
        throw new AppError(
          409,
          formatAlreadyUsedVoucherMessage(
            fresh.usedAt,
            fresh.usedLocation?.name ?? 'altă locație'
          )
        );
      }
      throw new AppError(409, 'Voucherul nu mai este activ.');
    }

    const usedLocation = await tx.location.findUnique({ where: { id: params.locationId } });

    return {
      message: `Voucher validat cu succes: ${voucher.reward.title}`,
      voucherCode: voucher.code,
      rewardTitle: voucher.reward.title,
      discountAmount: voucher.reward.discountAmount,
      guestName: voucher.guest.name,
      usedAt: now,
      usedLocationName: usedLocation?.name ?? '',
    };
  });
}
