import {
  FraudAlertType,
  LedgerEventType,
  Prisma,
  ServiceType,
  TransactionStatus,
  VoucherStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../middleware/auth.js';
import { createNotificationWithEmail } from '../notifications/mailer.js';
import { evaluateTransactionApprovalAndAlerts } from '../alerts/rules.js';
import { computeProportionalClawback, resolveCancellationImpact } from './cancellation.js';
import { processLotExpirationsAndWarnings } from './fifo.js';
import {
  addCalendarMonths,
  calculatePoints,
  calculateTier,
  selectBestCampaign,
} from './rules.js';

export const SIGNUP_BONUS_POINTS = 20;
export const FIRST_VISIT_BONUS_POINTS = 30;
export const OTHER_LOCATION_BONUS_POINTS = 50;

export async function getGuestSpendableBalance(
  tx: Prisma.TransactionClient,
  guestId: string,
  now: Date
): Promise<number> {
  const [user, lotsAgg] = await Promise.all([
    tx.user.findUniqueOrThrow({
      where: { id: guestId },
      select: { debtPoints: true },
    }),
    tx.pointLot.aggregate({
      where: {
        guestId,
        remainingPoints: { gt: 0 },
        expiresAt: { gt: now },
        expiredProcessed: false,
      },
      _sum: { remainingPoints: true },
    }),
  ]);

  return (lotsAgg._sum.remainingPoints ?? 0) - user.debtPoints;
}

export async function grantPointsLotAndOffsetDebt(
  tx: Prisma.TransactionClient,
  params: {
    guestId: string;
    points: number;
    sourceType: LedgerEventType;
    sourceTransactionId?: string;
    locationId?: string;
    actorUserId?: string;
    note: string;
    now: Date;
  }
): Promise<void> {
  if (params.points <= 0) return;

  const guest = await tx.user.findUniqueOrThrow({
    where: { id: params.guestId },
    select: { debtPoints: true },
  });

  const appliedToDebt = Math.min(guest.debtPoints, params.points);
  const remainingPoints = params.points - appliedToDebt;

  if (appliedToDebt > 0) {
    await tx.user.update({
      where: { id: params.guestId },
      data: { debtPoints: { decrement: appliedToDebt } },
    });
  }

  const lot = await tx.pointLot.create({
    data: {
      guestId: params.guestId,
      sourceTransactionId: params.sourceTransactionId,
      sourceType: params.sourceType,
      originalPoints: params.points,
      remainingPoints,
      earnedAt: params.now,
      expiresAt: addCalendarMonths(params.now, 12),
    },
  });

  const balanceAfter = await getGuestSpendableBalance(tx, params.guestId, params.now);

  await tx.loyaltyLedger.create({
    data: {
      guestId: params.guestId,
      locationId: params.locationId,
      actorUserId: params.actorUserId,
      transactionId: params.sourceTransactionId,
      lotId: lot.id,
      eventType: params.sourceType,
      pointsDelta: params.points,
      balanceAfter,
      note:
        appliedToDebt > 0
          ? `${params.note} (${appliedToDebt} pct acoperire sold negativ)`
          : params.note,
    },
  });
}

export async function syncGuestExpirationsAndWarnings(
  tx: Prisma.TransactionClient,
  guestId: string,
  now: Date
): Promise<void> {
  const guest = await tx.user.findUniqueOrThrow({
    where: { id: guestId },
    select: { id: true, email: true, name: true },
  });

  // 1. Refund expired unused vouchers back to original non-expired lots (Î35)
  const expiredVouchers = await tx.voucher.findMany({
    where: {
      guestId,
      status: VoucherStatus.ACTIVE,
      expiresAt: { lte: now },
    },
    include: { reward: true },
  });

  for (const voucher of expiredVouchers) {
    await tx.voucher.update({
      where: { id: voucher.id },
      data: { status: VoucherStatus.EXPIRED },
    });

    const allocations = voucher.lotAllocations as Array<{ lotId: string; points: number }>;
    let totalRestored = 0;

    for (const alloc of allocations) {
      const lot = await tx.pointLot.findUnique({ where: { id: alloc.lotId } });
      if (lot && lot.expiresAt > now && !lot.expiredProcessed) {
        await tx.pointLot.update({
          where: { id: lot.id },
          data: { remainingPoints: { increment: alloc.points } },
        });
        totalRestored += alloc.points;
      }
    }

    if (totalRestored > 0) {
      const balanceAfter = await getGuestSpendableBalance(tx, guestId, now);
      await tx.loyaltyLedger.create({
        data: {
          guestId,
          voucherId: voucher.id,
          eventType: LedgerEventType.VOUCHER_EXPIRE_REFUND,
          pointsDelta: totalRestored,
          balanceAfter,
          note: `Returnare ${totalRestored} pct din voucher expirat nefolosit (${voucher.reward.title})`,
        },
      });
    }

    await createNotificationWithEmail(tx, {
      userId: guestId,
      email: guest.email,
      title: 'Voucher expirat — puncte returnate',
      body: `Voucherul "${voucher.reward.title}" (${voucher.code}) a expirat nefolosit. ${totalRestored} puncte valide au fost returnate în contul tău.`,
      type: 'VOUCHER_EXPIRED',
      sendEmail: true,
    });
  }

  // 2. Process 12-month lot expirations and 30-day warnings (Î24, Î30)
  const lots = await tx.pointLot.findMany({
    where: {
      guestId,
      remainingPoints: { gt: 0 },
      expiredProcessed: false,
    },
  });

  const { expiredLots, warning30dLots } = processLotExpirationsAndWarnings(lots, now);

  for (const lot of expiredLots) {
    const expiredAmount = lot.remainingPoints;
    await tx.pointLot.update({
      where: { id: lot.id },
      data: { remainingPoints: 0, expiredProcessed: true },
    });
    const balanceAfter = await getGuestSpendableBalance(tx, guestId, now);
    await tx.loyaltyLedger.create({
      data: {
        guestId,
        lotId: lot.id,
        eventType: LedgerEventType.LOT_EXPIRE,
        pointsDelta: -expiredAmount,
        balanceAfter,
        note: `Expirare lot după 12 luni (${expiredAmount} pct)`,
      },
    });
  }

  for (const lot of warning30dLots) {
    await tx.pointLot.update({
      where: { id: lot.id },
      data: { expiryNotified30d: true },
    });
    const expDate = lot.expiresAt.toLocaleDateString('ro-RO');
    await createNotificationWithEmail(tx, {
      userId: guestId,
      email: guest.email,
      title: 'Atenție: ai puncte care expiră în următoarele 30 de zile',
      body: `Bună ${guest.name}, ai un lot de ${lot.remainingPoints} puncte care expiră pe ${expDate}. Te așteptăm la Poiana Avrigului sau Green Garden să le folosești!`,
      type: 'EXPIRY_30D',
      sendEmail: true,
    });
  }
}

export async function computeGuestTier(
  tx: Prisma.TransactionClient,
  guestId: string,
  now: Date
) {
  const windowStart = addCalendarMonths(now, -12);
  const agg = await tx.loyaltyLedger.aggregate({
    where: {
      guestId,
      createdAt: { gte: windowStart },
      eventType: {
        in: [
          LedgerEventType.SIGNUP_BONUS,
          LedgerEventType.FIRST_VISIT_BONUS,
          LedgerEventType.OTHER_LOCATION_BONUS,
          LedgerEventType.PURCHASE_EARN,
          LedgerEventType.CANCELLATION_CLAWBACK,
        ],
      },
    },
    _sum: { pointsDelta: true },
  });

  const earnedLast12Months = Math.max(0, agg._sum.pointsDelta ?? 0);
  return {
    earnedLast12Months,
    ...calculateTier(earnedLast12Months),
  };
}

async function awardApprovedPurchaseAndBonuses(
  tx: Prisma.TransactionClient,
  params: {
    transactionId: string;
    guestId: string;
    locationId: string;
    locationName: string;
    staffId: string;
    pointsCalculated: number;
    now: Date;
  }
): Promise<void> {
  await grantPointsLotAndOffsetDebt(tx, {
    guestId: params.guestId,
    points: params.pointsCalculated,
    sourceType: LedgerEventType.PURCHASE_EARN,
    sourceTransactionId: params.transactionId,
    locationId: params.locationId,
    actorUserId: params.staffId,
    note: `Acordare puncte achiziție la ${params.locationName}`,
    now: params.now,
  });

  // Check first visit bonus (+30 pct) and other-location first visit bonus (+50 pct)
  const priorApproved = await tx.purchaseTransaction.findMany({
    where: {
      guestId: params.guestId,
      status: { in: [TransactionStatus.APPROVED, TransactionStatus.PARTIALLY_REFUNDED] },
      id: { not: params.transactionId },
    },
    select: { locationId: true },
  });

  if (priorApproved.length === 0) {
    await grantPointsLotAndOffsetDebt(tx, {
      guestId: params.guestId,
      points: FIRST_VISIT_BONUS_POINTS,
      sourceType: LedgerEventType.FIRST_VISIT_BONUS,
      sourceTransactionId: params.transactionId,
      locationId: params.locationId,
      actorUserId: params.staffId,
      note: `Bonus prima vizită la ${params.locationName}`,
      now: params.now,
    });
  } else {
    const visitedHereBefore = priorApproved.some((t) => t.locationId === params.locationId);
    const visitedOtherBefore = priorApproved.some((t) => t.locationId !== params.locationId);
    if (!visitedHereBefore && visitedOtherBefore) {
      await grantPointsLotAndOffsetDebt(tx, {
        guestId: params.guestId,
        points: OTHER_LOCATION_BONUS_POINTS,
        sourceType: LedgerEventType.OTHER_LOCATION_BONUS,
        sourceTransactionId: params.transactionId,
        locationId: params.locationId,
        actorUserId: params.staffId,
        note: `Bonus prima vizită în cealaltă locație (${params.locationName})`,
        now: params.now,
      });
    }
  }
}

export async function recordPurchase(params: {
  guestId: string;
  staffId: string;
  locationId: string;
  serviceType: ServiceType;
  grossAmount: number;
  excludedAmount?: number;
  receiptRef?: string;
}) {
  const now = new Date();
  const excludedAmount = params.excludedAmount ?? 0;
  const eligibleAmount = Number((params.grossAmount - excludedAmount).toFixed(2));
  if (eligibleAmount <= 0) {
    throw new AppError(400, 'Suma eligibilă pentru puncte trebuie să fie mai mare ca 0.');
  }

  return prisma.$transaction(async (tx) => {
    const [guest, location, staff, campaigns] = await Promise.all([
      tx.user.findUnique({ where: { id: params.guestId } }),
      tx.location.findUnique({ where: { id: params.locationId } }),
      tx.user.findUnique({ where: { id: params.staffId } }),
      tx.campaign.findMany({ where: { isActive: true } }),
    ]);

    if (!guest || !guest.isActive) {
      throw new AppError(404, 'Oaspetele nu a fost găsit.');
    }
    if (!location) {
      throw new AppError(404, 'Locația nu există.');
    }
    if (!staff) {
      throw new AppError(404, 'Angajatul nu există.');
    }

    const bestCampaign = selectBestCampaign(campaigns, location.id, now);
    const multiplier = bestCampaign?.multiplier ?? 1;
    const pointsCalculated = calculatePoints(eligibleAmount, multiplier);

    const startOfDay = new Date(now);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [dailyCount, weeklyPairCount] = await Promise.all([
      tx.purchaseTransaction.count({
        where: {
          guestId: guest.id,
          locationId: location.id,
          createdAt: { gte: startOfDay },
          status: { not: TransactionStatus.REJECTED },
        },
      }),
      tx.purchaseTransaction.count({
        where: {
          staffId: staff.id,
          guestId: guest.id,
          createdAt: { gte: sevenDaysAgo },
          status: { not: TransactionStatus.REJECTED },
        },
      }),
    ]);

    const { requiresManagerApproval, alerts } = evaluateTransactionApprovalAndAlerts({
      eligibleAmount,
      dailyGuestLocationCountIncludingCurrent: dailyCount + 1,
      weeklyStaffGuestCountIncludingCurrent: weeklyPairCount + 1,
    });

    const transaction = await tx.purchaseTransaction.create({
      data: {
        guestId: guest.id,
        staffId: staff.id,
        locationId: location.id,
        serviceType: params.serviceType,
        receiptRef: params.receiptRef,
        grossAmount: params.grossAmount,
        excludedAmount,
        eligibleAmount,
        campaignId: bestCampaign?.id ?? null,
        campaignMultiplier: multiplier,
        pointsCalculated,
        status: requiresManagerApproval
          ? TransactionStatus.PENDING_APPROVAL
          : TransactionStatus.APPROVED,
        approvedById: requiresManagerApproval ? null : staff.id,
        approvedAt: requiresManagerApproval ? null : now,
      },
    });

    if (!requiresManagerApproval) {
      await awardApprovedPurchaseAndBonuses(tx, {
        transactionId: transaction.id,
        guestId: guest.id,
        locationId: location.id,
        locationName: location.name,
        staffId: staff.id,
        pointsCalculated,
        now,
      });
    } else {
      const managers = await tx.user.findMany({
        where: {
          isActive: true,
          OR: [
            { role: 'OWNER' },
            { role: 'MANAGER', locationId: location.id },
          ],
        },
        select: { id: true, email: true },
      });
      for (const mgr of managers) {
        await createNotificationWithEmail(tx, {
          userId: mgr.id,
          email: mgr.email,
          title: `Aprobare necesară (> 1.000 lei) — ${location.name}`,
          body: `Angajatul ${staff.name} a înregistrat un bon de ${eligibleAmount} lei (${pointsCalculated} pct) pentru ${guest.name}. Necesită aprobarea ta în aplicație.`,
          type: 'APPROVAL_NEEDED',
          sendEmail: true,
        });
      }
    }

    // Create non-blocking fraud alerts (Î43–Î46)
    const owners = await tx.user.findMany({
      where: { role: 'OWNER', isActive: true },
      select: { id: true, email: true },
    });

    for (const alertType of alerts) {
      const messageMap: Record<typeof alertType, string> = {
        HIGH_AMOUNT_PENDING: `Tranzacție de ${eligibleAmount} lei (> 1.000 lei) înregistrată de ${staff.name} pentru ${guest.name} la ${location.name}.`,
        DAILY_GUEST_LIMIT: `Oaspetele ${guest.name} a ajuns la ${dailyCount + 1} acordări astăzi la ${location.name}.`,
        WEEKLY_STAFF_GUEST_PAIR: `Angajatul ${staff.name} a acordat puncte de ${weeklyPairCount + 1} ori în ultimele 7 zile oaspetelui ${guest.name}.`,
      };

      await tx.fraudAlert.create({
        data: {
          type: alertType as FraudAlertType,
          locationId: location.id,
          guestId: guest.id,
          staffId: staff.id,
          transactionId: transaction.id,
          message: messageMap[alertType],
        },
      });

      if (alertType !== 'HIGH_AMOUNT_PENDING') {
        for (const owner of owners) {
          await createNotificationWithEmail(tx, {
            userId: owner.id,
            email: owner.email,
            title: `Alertă anti-fraudă — ${location.name}`,
            body: messageMap[alertType],
            type: 'FRAUD_ALERT',
            sendEmail: true,
          });
        }
      }
    }

    const newBalance = await getGuestSpendableBalance(tx, guest.id, now);
    const tierInfo = await computeGuestTier(tx, guest.id, now);

    return {
      transaction,
      requiresManagerApproval,
      alertsTriggered: alerts,
      guestBalance: newBalance,
      guestTier: tierInfo,
    };
  });
}

export async function decidePendingTransaction(params: {
  transactionId: string;
  actorId: string;
  actorRole: string;
  actorLocationId: string | null;
  decision: 'APPROVE' | 'REJECT';
  reason?: string;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const trx = await tx.purchaseTransaction.findUnique({
      where: { id: params.transactionId },
      include: { location: true, guest: true },
    });
    if (!trx) throw new AppError(404, 'Tranzacția nu a fost găsită.');
    if (trx.status !== TransactionStatus.PENDING_APPROVAL) {
      throw new AppError(400, 'Tranzacția nu este în așteptarea aprobării.');
    }
    if (params.actorRole === 'MANAGER' && params.actorLocationId !== trx.locationId) {
      throw new AppError(403, 'Managerul poate aproba doar tranzacții din locația sa.');
    }

    if (params.decision === 'REJECT') {
      return tx.purchaseTransaction.update({
        where: { id: trx.id },
        data: {
          status: TransactionStatus.REJECTED,
          approvedById: params.actorId,
          approvedAt: now,
          cancellationReason: params.reason ?? 'Respins de manager',
        },
      });
    }

    const updated = await tx.purchaseTransaction.update({
      where: { id: trx.id },
      data: {
        status: TransactionStatus.APPROVED,
        approvedById: params.actorId,
        approvedAt: now,
      },
    });

    await awardApprovedPurchaseAndBonuses(tx, {
      transactionId: trx.id,
      guestId: trx.guestId,
      locationId: trx.locationId,
      locationName: trx.location.name,
      staffId: trx.staffId,
      pointsCalculated: trx.pointsCalculated,
      now,
    });

    return updated;
  });
}

export async function cancelOrRefundTransaction(params: {
  transactionId: string;
  actorId: string;
  actorRole: string;
  actorLocationId: string | null;
  refundAmount: number;
  reason: string;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const trx = await tx.purchaseTransaction.findUnique({
      where: { id: params.transactionId },
      include: { location: true },
    });

    if (!trx) throw new AppError(404, 'Tranzacția nu a fost găsită.');
    if (params.actorRole === 'MANAGER' && params.actorLocationId !== trx.locationId) {
      throw new AppError(403, 'Managerul poate anula doar tranzacții din locația sa.');
    }
    if (
      trx.status !== TransactionStatus.APPROVED &&
      trx.status !== TransactionStatus.PARTIALLY_REFUNDED
    ) {
      throw new AppError(400, 'Doar tranzacțiile aprobate pot fi anulate sau rambursate.');
    }

    const eligibleNum = Number(trx.eligibleAmount);
    const alreadyCancelledNum = Number(trx.cancelledAmount);
    const maxRemainingRefund = Number((eligibleNum - alreadyCancelledNum).toFixed(2));

    if (params.refundAmount <= 0 || params.refundAmount > maxRemainingRefund) {
      throw new AppError(
        400,
        `Suma de rambursare trebuie să fie între 0.01 și ${maxRemainingRefund} lei.`
      );
    }

    const remainingOriginalPoints = trx.pointsCalculated - trx.cancelledPoints;
    const pointsToClawback =
      params.refundAmount === maxRemainingRefund
        ? remainingOriginalPoints
        : computeProportionalClawback(trx.pointsCalculated, eligibleNum, params.refundAmount);

    const lot = await tx.pointLot.findFirst({
      where: {
        sourceTransactionId: trx.id,
        sourceType: LedgerEventType.PURCHASE_EARN,
      },
    });

    const activeVouchers = await tx.voucher.findMany({
      where: { guestId: trx.guestId, status: VoucherStatus.ACTIVE },
      include: { reward: true },
    });

    const activeVouchersUsingLot: Array<{ voucherId: string; pointsFromThisLot: number }> = [];
    if (lot) {
      for (const v of activeVouchers) {
        const allocations = v.lotAllocations as Array<{ lotId: string; points: number }>;
        const match = allocations.find((a) => a.lotId === lot.id);
        if (match) {
          activeVouchersUsingLot.push({ voucherId: v.id, pointsFromThisLot: match.points });
        }
      }
    }

    let impact;
    try {
      impact = resolveCancellationImpact({
        transactionCreatedAt: trx.createdAt,
        now,
        reason: params.reason,
        lotRemainingPoints: lot?.remainingPoints ?? 0,
        pointsToClawback,
        activeVouchersUsingLot,
      });
    } catch (err) {
      throw new AppError(400, (err as Error).message);
    }

    // Invalidate affected active vouchers and restore any OTHER lots they consumed
    for (const voucherId of impact.vouchersToInvalidate) {
      const voucher = activeVouchers.find((v) => v.id === voucherId)!;
      await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: VoucherStatus.INVALIDATED,
          invalidatedReason: `Anulare plată: ${params.reason}`,
        },
      });

      const allocations = voucher.lotAllocations as Array<{ lotId: string; points: number }>;
      for (const alloc of allocations) {
        await tx.pointLot.update({
          where: { id: alloc.lotId },
          data: { remainingPoints: { increment: alloc.points } },
        });
      }

      const balAfterInvalid = await getGuestSpendableBalance(tx, trx.guestId, now);
      await tx.loyaltyLedger.create({
        data: {
          guestId: trx.guestId,
          voucherId: voucher.id,
          actorUserId: params.actorId,
          eventType: LedgerEventType.VOUCHER_EXPIRE_REFUND,
          pointsDelta: voucher.pointsSpent,
          balanceAfter: balAfterInvalid,
          note: `Invalidare automată voucher ${voucher.code} la anularea plății`,
        },
      });
    }

    if (lot) {
      await tx.pointLot.update({
        where: { id: lot.id },
        data: { remainingPoints: impact.newLotRemainingPoints },
      });
    }

    if (impact.addedDebtPoints > 0) {
      await tx.user.update({
        where: { id: trx.guestId },
        data: { debtPoints: { increment: impact.addedDebtPoints } },
      });
    }

    const newCancelledAmount = Number((alreadyCancelledNum + params.refundAmount).toFixed(2));
    const isFull = newCancelledAmount >= eligibleNum;

    const updatedTrx = await tx.purchaseTransaction.update({
      where: { id: trx.id },
      data: {
        status: isFull ? TransactionStatus.CANCELLED : TransactionStatus.PARTIALLY_REFUNDED,
        cancelledAmount: newCancelledAmount,
        cancelledPoints: trx.cancelledPoints + pointsToClawback,
        cancellationReason: params.reason.trim(),
        cancelledById: params.actorId,
        cancelledAt: now,
      },
    });

    const finalBalance = await getGuestSpendableBalance(tx, trx.guestId, now);

    await tx.loyaltyLedger.create({
      data: {
        guestId: trx.guestId,
        locationId: trx.locationId,
        actorUserId: params.actorId,
        transactionId: trx.id,
        lotId: lot?.id,
        eventType: LedgerEventType.CANCELLATION_CLAWBACK,
        pointsDelta: -pointsToClawback,
        balanceAfter: finalBalance,
        note: `Anulare/rambursare (${params.refundAmount} lei): ${params.reason.trim()}`,
      },
    });

    return {
      transaction: updatedTrx,
      pointsClawedBack: pointsToClawback,
      invalidatedVouchers: impact.vouchersToInvalidate,
      newGuestBalance: finalBalance,
    };
  });
}
