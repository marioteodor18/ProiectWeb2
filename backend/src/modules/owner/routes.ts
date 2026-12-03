import { LedgerEventType, Role, TransactionStatus, VoucherStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticateJWT, requireRole } from '../../middleware/auth.js';
import { addCalendarMonths, calculateTier } from '../loyalty/rules.js';
import { computeCohortRetention } from './cohorts.js';

export const ownerRouter = Router();

ownerRouter.use(authenticateJWT, requireRole(Role.OWNER));

ownerRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const now = new Date();
    const twoMonthsAgo = addCalendarMonths(now, -2);
    const twelveMonthsAgo = addCalendarMonths(now, -12);
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [
      locations,
      inCirculationAgg,
      activeGuestsTx,
      approvedTxAll,
      usedVouchers,
      ledgerLast12m,
      unacknowledgedAlertsCount,
    ] = await Promise.all([
      prisma.location.findMany({ orderBy: { name: 'asc' } }),
      prisma.pointLot.aggregate({
        where: {
          remainingPoints: { gt: 0 },
          expiresAt: { gt: now },
          expiredProcessed: false,
        },
        _sum: { remainingPoints: true },
      }),
      prisma.purchaseTransaction.findMany({
        where: {
          status: { in: [TransactionStatus.APPROVED, TransactionStatus.PARTIALLY_REFUNDED] },
          createdAt: { gte: twoMonthsAgo },
        },
        select: { guestId: true },
      }),
      prisma.purchaseTransaction.findMany({
        where: {
          status: { in: [TransactionStatus.APPROVED, TransactionStatus.PARTIALLY_REFUNDED] },
        },
        select: {
          guestId: true,
          locationId: true,
          pointsCalculated: true,
          cancelledPoints: true,
          createdAt: true,
        },
      }),
      prisma.voucher.findMany({
        where: { status: VoucherStatus.USED },
        select: { usedLocationId: true, pointsSpent: true, usedAt: true },
      }),
      prisma.loyaltyLedger.findMany({
        where: {
          createdAt: { gte: twelveMonthsAgo },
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
        include: {
          guest: { select: { id: true, name: true, phone: true, email: true } },
        },
      }),
      prisma.fraudAlert.count({ where: { acknowledged: false } }),
    ]);

    const activeGuestIds = new Set(activeGuestsTx.map((t) => t.guestId));

    // Retention: guests who visited in >= 2 distinct calendar months vs total visiting guests
    const guestMonthsMap = new Map<string, Set<string>>();
    for (const tx of approvedTxAll) {
      const ym = tx.createdAt.toISOString().slice(0, 7);
      if (!guestMonthsMap.has(tx.guestId)) guestMonthsMap.set(tx.guestId, new Set());
      guestMonthsMap.get(tx.guestId)!.add(ym);
    }
    const totalVisitingGuests = guestMonthsMap.size;
    const returningGuests = Array.from(guestMonthsMap.values()).filter((s) => s.size >= 2).length;
    const retentionRatePercent =
      totalVisitingGuests > 0 ? Math.round((returningGuests / totalVisitingGuests) * 100) : 0;

    // Location comparison (Poiana Avrigului vs Green Garden)
    const locationStats = locations.map((loc) => {
      const locTxs = approvedTxAll.filter((t) => t.locationId === loc.id);
      const locMonthTxs = locTxs.filter((t) => t.createdAt >= startOfMonth);
      const locVouchers = usedVouchers.filter((v) => v.usedLocationId === loc.id);
      const locMonthVouchers = locVouchers.filter((v) => v.usedAt && v.usedAt >= startOfMonth);

      const distinctGuests = new Set(locTxs.map((t) => t.guestId)).size;
      const totalPointsAwarded = locTxs.reduce(
        (sum, t) => sum + (t.pointsCalculated - t.cancelledPoints),
        0
      );
      const monthPointsAwarded = locMonthTxs.reduce(
        (sum, t) => sum + (t.pointsCalculated - t.cancelledPoints),
        0
      );
      const totalPointsRedeemed = locVouchers.reduce((sum, v) => sum + v.pointsSpent, 0);
      const monthPointsRedeemed = locMonthVouchers.reduce((sum, v) => sum + v.pointsSpent, 0);

      return {
        locationId: loc.id,
        code: loc.code,
        name: loc.name,
        distinctGuests,
        totalPointsAwarded,
        monthPointsAwarded,
        vouchersUsedCount: locVouchers.length,
        totalPointsRedeemed,
        monthPointsRedeemed,
      };
    });

    // Top loyal guests (by earned points in trailing 12 months)
    const guestScoreMap = new Map<
      string,
      { id: string; name: string; phone: string; email: string; earned12m: number }
    >();
    for (const entry of ledgerLast12m) {
      if (!guestScoreMap.has(entry.guestId)) {
        guestScoreMap.set(entry.guestId, {
          id: entry.guest.id,
          name: entry.guest.name,
          phone: entry.guest.phone,
          email: entry.guest.email,
          earned12m: 0,
        });
      }
      guestScoreMap.get(entry.guestId)!.earned12m += entry.pointsDelta;
    }

    const topLoyalGuests = Array.from(guestScoreMap.values())
      .map((g) => ({
        ...g,
        earned12m: Math.max(0, g.earned12m),
        tier: calculateTier(Math.max(0, g.earned12m)).tier,
      }))
      .sort((a, b) => b.earned12m - a.earned12m)
      .slice(0, 10);

    const cohorts = computeCohortRetention(approvedTxAll, now);

    res.json({
      pointsInCirculation: inCirculationAgg._sum.remainingPoints ?? 0,
      activeGuestsLast2Months: activeGuestIds.size,
      totalVisitingGuests,
      returningGuests,
      retentionRatePercent,
      unacknowledgedAlertsCount,
      locationStats,
      topLoyalGuests,
      cohorts,
    });
  } catch (err) {
    next(err);
  }
});

ownerRouter.get('/campaigns', async (_req, res, next) => {
  try {
    const campaigns = await prisma.campaign.findMany({
      include: { location: { select: { id: true, name: true } } },
      orderBy: { startDate: 'desc' },
    });
    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
});

const campaignSchema = z.object({
  name: z.string().trim().min(3),
  description: z.string().trim().optional(),
  multiplier: z.coerce.number().int().min(2).max(5).default(2),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  weekdaysOnly: z.boolean().default(false),
  locationId: z.string().nullable().optional(),
});

ownerRouter.post('/campaigns', async (req, res, next) => {
  try {
    const data = campaignSchema.parse(req.body);
    const campaign = await prisma.campaign.create({
      data: {
        name: data.name,
        description: data.description,
        multiplier: data.multiplier,
        startDate: data.startDate,
        endDate: data.endDate,
        weekdaysOnly: data.weekdaysOnly,
        locationId: data.locationId || null,
        createdById: req.user!.id,
      },
      include: { location: { select: { id: true, name: true } } },
    });
    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
});

ownerRouter.patch('/campaigns/:id/toggle', async (req, res, next) => {
  try {
    const existing = await prisma.campaign.findUniqueOrThrow({ where: { id: req.params.id } });
    const updated = await prisma.campaign.update({
      where: { id: existing.id },
      data: { isActive: !existing.isActive },
    });
    res.json({ campaign: updated });
  } catch (err) {
    next(err);
  }
});

ownerRouter.get('/alerts', async (_req, res, next) => {
  try {
    const alerts = await prisma.fraudAlert.findMany({
      include: {
        location: { select: { name: true } },
        guest: { select: { name: true, phone: true } },
        staff: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

ownerRouter.patch('/alerts/:id/acknowledge', async (req, res, next) => {
  try {
    const updated = await prisma.fraudAlert.update({
      where: { id: req.params.id },
      data: { acknowledged: true },
    });
    res.json({ alert: updated });
  } catch (err) {
    next(err);
  }
});
