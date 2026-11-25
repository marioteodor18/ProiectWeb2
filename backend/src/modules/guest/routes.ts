import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticateJWT } from '../../middleware/auth.js';
import {
  computeGuestTier,
  getGuestSpendableBalance,
  syncGuestExpirationsAndWarnings,
} from '../loyalty/service.js';
import { issueVoucherForGuest } from '../vouchers/service.js';

export const guestRouter = Router();

guestRouter.use(authenticateJWT);

guestRouter.get('/summary', async (req, res, next) => {
  try {
    const guestId = req.user!.id;
    const now = new Date();
    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const summary = await prisma.$transaction(async (tx) => {
      await syncGuestExpirationsAndWarnings(tx, guestId, now);

      const [user, spendableBalance, tierInfo, activeLots, ledger, vouchers, notifications] =
        await Promise.all([
          tx.user.findUniqueOrThrow({
            where: { id: guestId },
            select: { id: true, name: true, email: true, phone: true, qrToken: true, debtPoints: true },
          }),
          getGuestSpendableBalance(tx, guestId, now),
          computeGuestTier(tx, guestId, now),
          tx.pointLot.findMany({
            where: {
              guestId,
              remainingPoints: { gt: 0 },
              expiresAt: { gt: now },
              expiredProcessed: false,
            },
            orderBy: { expiresAt: 'asc' },
          }),
          tx.loyaltyLedger.findMany({
            where: { guestId },
            include: { location: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
          tx.voucher.findMany({
            where: { guestId },
            include: {
              reward: true,
              usedLocation: { select: { name: true } },
            },
            orderBy: { issuedAt: 'desc' },
          }),
          tx.notification.findMany({
            where: { userId: guestId },
            orderBy: { createdAt: 'desc' },
            take: 20,
          }),
        ]);

      const expiringSoonLots = activeLots.filter((l) => l.expiresAt <= thirtyDaysAhead);

      return {
        guest: user,
        spendableBalance,
        tier: tierInfo,
        expiringSoonLots,
        activeLots,
        ledger,
        vouchers,
        notifications,
      };
    });

    res.json(summary);
  } catch (err) {
    next(err);
  }
});

guestRouter.get('/rewards', async (_req, res, next) => {
  try {
    const now = new Date();
    const [rewards, activeCampaigns] = await Promise.all([
      prisma.reward.findMany({
        where: { isActive: true },
        orderBy: { pointsCost: 'asc' },
      }),
      prisma.campaign.findMany({
        where: { isActive: true, endDate: { gte: now } },
        include: { location: { select: { name: true } } },
        orderBy: { startDate: 'asc' },
      }),
    ]);
    res.json({ rewards, activeCampaigns });
  } catch (err) {
    next(err);
  }
});

const issueVoucherSchema = z.object({
  rewardId: z.string().min(1),
});

guestRouter.post('/vouchers', async (req, res, next) => {
  try {
    const { rewardId } = issueVoucherSchema.parse(req.body);
    const result = await issueVoucherForGuest(req.user!.id, rewardId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

guestRouter.post('/notifications/read', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
