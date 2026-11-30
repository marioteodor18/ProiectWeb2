import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Role, TransactionStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { AppError, authenticateJWT, requireRole } from '../../middleware/auth.js';
import { cancelOrRefundTransaction, decidePendingTransaction } from '../loyalty/service.js';

export const managerRouter = Router();

managerRouter.use(authenticateJWT, requireRole(Role.MANAGER, Role.OWNER));

managerRouter.get('/pending-approvals', async (req, res, next) => {
  try {
    const locationFilter =
      req.user!.role === Role.MANAGER ? req.user!.locationId! : undefined;

    const pending = await prisma.purchaseTransaction.findMany({
      where: {
        status: TransactionStatus.PENDING_APPROVAL,
        ...(locationFilter ? { locationId: locationFilter } : {}),
      },
      include: {
        guest: { select: { id: true, name: true, phone: true } },
        staff: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ pending });
  } catch (err) {
    next(err);
  }
});

const decisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().optional(),
});

managerRouter.post('/transactions/:id/decision', async (req, res, next) => {
  try {
    const data = decisionSchema.parse(req.body);
    const updated = await decidePendingTransaction({
      transactionId: req.params.id,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      actorLocationId: req.user!.locationId,
      decision: data.decision,
      reason: data.reason,
    });
    res.json({ transaction: updated });
  } catch (err) {
    next(err);
  }
});

const cancelSchema = z.object({
  refundAmount: z.coerce.number().positive(),
  reason: z.string().trim().min(3, 'Motivul scris este obligatoriu.'),
});

managerRouter.post('/transactions/:id/cancel', async (req, res, next) => {
  try {
    const data = cancelSchema.parse(req.body);
    const result = await cancelOrRefundTransaction({
      transactionId: req.params.id,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      actorLocationId: req.user!.locationId,
      refundAmount: data.refundAmount,
      reason: data.reason,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

managerRouter.get('/transactions', async (req, res, next) => {
  try {
    const locationFilter =
      req.user!.role === Role.MANAGER ? req.user!.locationId! : undefined;

    const transactions = await prisma.purchaseTransaction.findMany({
      where: locationFilter ? { locationId: locationFilter } : undefined,
      include: {
        guest: { select: { id: true, name: true, phone: true } },
        staff: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    res.json({ transactions });
  } catch (err) {
    next(err);
  }
});

managerRouter.get('/staff', async (req, res, next) => {
  try {
    const locationFilter =
      req.user!.role === Role.MANAGER ? req.user!.locationId! : undefined;

    const staff = await prisma.user.findMany({
      where: {
        role: { in: req.user!.role === Role.OWNER ? [Role.STAFF, Role.MANAGER] : [Role.STAFF] },
        ...(locationFilter ? { locationId: locationFilter } : {}),
      },
      include: { location: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      staff: staff.map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        phone: s.phone,
        role: s.role,
        isActive: s.isActive,
        locationId: s.locationId,
        locationName: s.location?.name ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(8),
  password: z.string().min(6),
  role: z.enum(['STAFF', 'MANAGER']).default('STAFF'),
  locationId: z.string().optional(),
});

managerRouter.post('/staff', async (req, res, next) => {
  try {
    const data = createStaffSchema.parse(req.body);
    if (req.user!.role === Role.MANAGER && data.role !== 'STAFF') {
      throw new AppError(403, 'Managerul de locație poate crea doar conturi de angajat.');
    }

    const effectiveLocationId =
      req.user!.role === Role.MANAGER ? req.user!.locationId : data.locationId;
    if (!effectiveLocationId) {
      throw new AppError(400, 'Selectează locația angajatului.');
    }

    const exists = await prisma.user.findFirst({
      where: { OR: [{ email: data.email }, { phone: data.phone }] },
    });
    if (exists) {
      throw new AppError(409, 'Există deja un utilizator cu acest email sau telefon.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        passwordHash,
        role: data.role as Role,
        locationId: effectiveLocationId,
        consentAccepted: true,
        consentAt: new Date(),
        qrToken: `PW2-S-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      },
      include: { location: { select: { name: true } } },
    });

    res.status(201).json({
      staff: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        locationId: user.locationId,
        locationName: user.location?.name ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

managerRouter.patch('/staff/:id/toggle', async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target || target.role === Role.OWNER || target.role === Role.GUEST) {
      throw new AppError(404, 'Cont de echipă negăsit.');
    }
    if (
      req.user!.role === Role.MANAGER &&
      (target.locationId !== req.user!.locationId || target.role !== Role.STAFF)
    ) {
      throw new AppError(403, 'Poți gestiona doar angajații din locația ta.');
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { isActive: !target.isActive },
      select: { id: true, isActive: true },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

managerRouter.get('/rewards', async (_req, res, next) => {
  try {
    const rewards = await prisma.reward.findMany({
      orderBy: { pointsCost: 'asc' },
    });
    res.json({ rewards });
  } catch (err) {
    next(err);
  }
});

const createRewardSchema = z.object({
  title: z.string().trim().min(3, 'Titlul ofertei trebuie să aibă minim 3 caractere.'),
  description: z.string().trim().min(5, 'Descrierea trebuie să aibă minim 5 caractere.'),
  pointsCost: z.coerce.number().int().min(10, 'Costul minim este 10 puncte.'),
  discountAmount: z.coerce.number().positive().optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
});

managerRouter.post('/rewards', async (req, res, next) => {
  try {
    const data = createRewardSchema.parse(req.body);
    const code = `OFERTA-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const reward = await prisma.reward.create({
      data: {
        code,
        title: data.title,
        description: data.description,
        pointsCost: data.pointsCost,
        discountAmount: data.discountAmount ?? null,
        imageUrl: data.imageUrl || null,
        isActive: true,
      },
    });

    res.status(201).json({ reward });
  } catch (err) {
    next(err);
  }
});

managerRouter.patch('/rewards/:id/toggle', async (req, res, next) => {
  try {
    const existing = await prisma.reward.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, 'Oferta nu a fost găsită.');
    }

    const updated = await prisma.reward.update({
      where: { id: existing.id },
      data: { isActive: !existing.isActive },
    });
    res.json({ reward: updated });
  } catch (err) {
    next(err);
  }
});
