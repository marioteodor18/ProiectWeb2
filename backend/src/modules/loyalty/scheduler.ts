import { VoucherStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { syncGuestExpirationsAndWarnings } from './service.js';
import { expireStaleVouchersForGuest } from '../vouchers/service.js';

/**
 * Runs a single sweep to expire stale point lots, send 30-day expiry warnings,
 * and expire/refund stale 10-minute vouchers.
 */
export async function runScheduledExpirationJob(now: Date = new Date()): Promise<{
  guestsProcessed: number;
}> {
  const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [lotGuests, voucherGuests] = await Promise.all([
    prisma.pointLot.findMany({
      where: {
        remainingPoints: { gt: 0 },
        expiredProcessed: false,
        OR: [
          { expiresAt: { lte: now } },
          { expiresAt: { lte: thirtyDaysAhead }, expiryNotified30d: false },
        ],
      },
      select: { guestId: true },
      distinct: ['guestId'],
    }),
    prisma.voucher.findMany({
      where: {
        status: VoucherStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      select: { guestId: true },
      distinct: ['guestId'],
    }),
  ]);

  const guestIds = new Set<string>([
    ...lotGuests.map((g) => g.guestId),
    ...voucherGuests.map((g) => g.guestId),
  ]);

  for (const guestId of guestIds) {
    await prisma.$transaction(async (tx) => {
      await expireStaleVouchersForGuest(tx, guestId, now);
      await syncGuestExpirationsAndWarnings(tx, guestId, now);
    });
  }

  return { guestsProcessed: guestIds.size };
}

/**
 * Starts the recurring background job for point lot and voucher expirations.
 */
export function startExpirationScheduler(intervalMs = 60_000): NodeJS.Timeout {
  const initialTimer = setTimeout(() => {
    runScheduledExpirationJob().catch((err) => {
      console.error('Scheduled expiration job failed:', err);
    });
  }, 5_000);
  initialTimer.unref();

  const timer = setInterval(() => {
    runScheduledExpirationJob().catch((err) => {
      console.error('Scheduled expiration job failed:', err);
    });
  }, intervalMs);
  timer.unref();

  return timer;
}
