import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { authenticateJWT, AppError } from '../../middleware/auth.js';
import {
  computeGuestTier,
  getGuestSpendableBalance,
  syncGuestExpirationsAndWarnings,
} from '../loyalty/service.js';
import { expireStaleVouchersForGuest, issueVoucherForGuest } from '../vouchers/service.js';

export const guestRouter = Router();

guestRouter.use(authenticateJWT);

guestRouter.get('/summary', async (req, res, next) => {
  try {
    const guestId = req.user!.id;
    const now = new Date();
    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const summary = await prisma.$transaction(async (tx) => {
      await expireStaleVouchersForGuest(tx, guestId, now);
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

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Numele trebuie să conțină minim 2 caractere.').optional(),
  email: z.string().trim().email('Adresă de email invalidă.').toLowerCase().optional(),
  phone: z.string().trim().min(8, 'Numărul de telefon este invalid.').optional(),
  currentPassword: z.string().min(1, 'Introdu parola curentă pentru a confirma modificările.').optional(),
  newPassword: z.string().min(4, 'Noua parolă trebuie să aibă minim 4 caractere.').optional(),
});

guestRouter.put('/profile', async (req, res, next) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const userId = req.user!.id;

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    // Dacă se dorește schimbarea parolei sau actualizări sensibile, validăm parola curentă
    if (data.newPassword || (data.email && data.email !== user.email) || (data.phone && data.phone !== user.phone)) {
      if (!data.currentPassword) {
        throw new AppError(400, 'Pentru a schimba datele de contact sau parola, este necesară parola curentă.');
      }
      const match = await bcrypt.compare(data.currentPassword, user.passwordHash);
      if (!match) {
        throw new AppError(400, 'Parola curentă introdusă este incorectă.');
      }
    }

    // Verificăm dacă noul email sau noul telefon sunt deja utilizate de altcineva
    if (data.email && data.email !== user.email) {
      const existingEmail = await prisma.user.findFirst({
        where: { email: data.email, NOT: { id: userId } },
      });
      if (existingEmail) {
        throw new AppError(409, 'Această adresă de email este deja utilizată de alt cont.');
      }
    }

    if (data.phone && data.phone !== user.phone) {
      const existingPhone = await prisma.user.findFirst({
        where: { phone: data.phone, NOT: { id: userId } },
      });
      if (existingPhone) {
        throw new AppError(409, 'Acest număr de telefon este deja utilizat de alt cont.');
      }
    }

    let updatedPasswordHash = user.passwordHash;
    if (data.newPassword) {
      updatedPasswordHash = await bcrypt.hash(data.newPassword, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name ?? user.name,
        email: data.email ?? user.email,
        phone: data.phone ?? user.phone,
        passwordHash: updatedPasswordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        qrToken: true,
      },
    });

    res.json({
      message: 'Profilul a fost actualizat cu succes.',
      user: updatedUser,
    });
  } catch (err) {
    next(err);
  }
});
