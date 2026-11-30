import { Role, ServiceType } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { AppError, authenticateJWT, requireRole } from '../../middleware/auth.js';
import { computeGuestTier, getGuestSpendableBalance, recordPurchase } from '../loyalty/service.js';
import { redeemVoucherAtPOS } from '../vouchers/service.js';

export const staffRouter = Router();

staffRouter.use(authenticateJWT, requireRole(Role.STAFF, Role.MANAGER, Role.OWNER));

function resolveEffectiveLocationId(
  user: { role: Role; locationId: string | null },
  bodyLocationId?: string
): string {
  if (user.role === Role.STAFF) {
    if (!user.locationId) {
      throw new AppError(403, 'Contul tău de angajat nu are o locație alocată.');
    }
    if (bodyLocationId && bodyLocationId !== user.locationId) {
      throw new AppError(
        403,
        'Ca angajat, poți acorda puncte și valida vouchere doar la locația ta alocată.'
      );
    }
    return user.locationId;
  }

  if (bodyLocationId) return bodyLocationId;
  if (user.locationId) return user.locationId;
  throw new AppError(400, 'Selectează locația pentru această operațiune.');
}

staffRouter.get('/guests/lookup', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 3) {
      throw new AppError(400, 'Introdu minim 3 caractere (cod QR sau număr de telefon).');
    }

    const now = new Date();
    const cleanToken = q.replace(/^.*[?&/=]/, '').toUpperCase();
    const matches = await prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { qrToken: cleanToken },
          { qrToken: q.toUpperCase() },
          { phone: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: 10,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        qrToken: true,
        role: true,
      },
    });

    const enriched = await Promise.all(
      matches.map(async (u) => {
        const [balance, tier] = await Promise.all([
          getGuestSpendableBalance(prisma, u.id, now),
          computeGuestTier(prisma, u.id, now),
        ]);
        return {
          ...u,
          spendableBalance: balance,
          tier: tier.tier,
          discountPercent: tier.discountPercent,
        };
      })
    );

    res.json({ guests: enriched });
  } catch (err) {
    next(err);
  }
});

const purchaseSchema = z.object({
  guestId: z.string().min(1),
  locationId: z.string().optional(),
  serviceType: z.nativeEnum(ServiceType).default(ServiceType.ACCOMMODATION),
  grossAmount: z.coerce.number().positive('Suma trebuie să fie pozitivă.'),
  excludedAmount: z.coerce.number().min(0).default(0),
  receiptRef: z.string().trim().max(100).optional(),
});

staffRouter.post('/purchases', async (req, res, next) => {
  try {
    const data = purchaseSchema.parse(req.body);
    const locationId = resolveEffectiveLocationId(req.user!, data.locationId);

    const result = await recordPurchase({
      guestId: data.guestId,
      staffId: req.user!.id,
      locationId,
      serviceType: data.serviceType,
      grossAmount: data.grossAmount,
      excludedAmount: data.excludedAmount,
      receiptRef: data.receiptRef,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

const redeemSchema = z.object({
  code: z.string().trim().min(4),
  locationId: z.string().optional(),
});

staffRouter.post('/vouchers/redeem', async (req, res, next) => {
  try {
    const data = redeemSchema.parse(req.body);
    const locationId = resolveEffectiveLocationId(req.user!, data.locationId);

    const result = await redeemVoucherAtPOS({
      code: data.code,
      staffId: req.user!.id,
      locationId,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

staffRouter.get('/activity', async (req, res, next) => {
  try {
    const locationFilter =
      req.user!.role === Role.OWNER
        ? req.query.locationId
          ? String(req.query.locationId)
          : undefined
        : req.user!.locationId!;

    const [transactions, vouchers] = await Promise.all([
      prisma.purchaseTransaction.findMany({
        where: locationFilter ? { locationId: locationFilter } : undefined,
        include: {
          guest: { select: { name: true, phone: true } },
          staff: { select: { name: true } },
          location: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.voucher.findMany({
        where: {
          status: 'USED',
          ...(locationFilter ? { usedLocationId: locationFilter } : {}),
        },
        include: {
          reward: true,
          guest: { select: { name: true, phone: true } },
          usedByStaff: { select: { name: true } },
          usedLocation: { select: { name: true } },
        },
        orderBy: { usedAt: 'desc' },
        take: 20,
      }),
    ]);

    res.json({ transactions, vouchers });
  } catch (err) {
    next(err);
  }
});
