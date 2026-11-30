import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { LedgerEventType, Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { AppError, authenticateJWT, signAuthToken } from '../../middleware/auth.js';
import { grantPointsLotAndOffsetDebt, SIGNUP_BONUS_POINTS } from '../loyalty/service.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Numele trebuie să aibă minim 2 caractere.'),
  phone: z.string().trim().min(8, 'Numărul de telefon este invalid.'),
  email: z.string().trim().email('Adresa de email este invalidă.').toLowerCase().optional().or(z.literal('')),
  password: z.string().min(4, 'Parola trebuie să aibă minim 4 caractere.'),
  consentAccepted: z.boolean().refine((val) => val === true, {
    message: 'Este necesar acordul pentru prelucrarea datelor și primirea notificărilor.',
  }),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Introdu email-ul sau numărul de telefon.'),
  password: z.string().min(1, 'Introdu parola.'),
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const now = new Date();
    const resolvedEmail =
      data.email && data.email.length > 0
        ? data.email
        : `${data.phone.replace(/\D/g, '')}@oaspete.poianaavrigului.ro`;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: resolvedEmail }, { phone: data.phone }],
      },
    });
    if (existing) {
      throw new AppError(409, 'Există deja un cont cu acest număr de telefon sau email.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const qrToken = `PW2-G-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          phone: data.phone,
          email: resolvedEmail,
          passwordHash,
          role: Role.GUEST,
          consentAccepted: true,
          consentAt: now,
          qrToken,
        },
      });

      await grantPointsLotAndOffsetDebt(tx, {
        guestId: created.id,
        points: SIGNUP_BONUS_POINTS,
        sourceType: LedgerEventType.SIGNUP_BONUS,
        note: 'Bonus de bun venit la înscriere (+20 pct)',
        now,
      });

      return created;
    });

    const token = signAuthToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      locationId: user.locationId,
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        qrToken: user.qrToken,
        avatarUrl: user.avatarUrl ?? null,
        locationId: user.locationId,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const normalized = data.identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { phone: data.identifier }],
      },
      include: { location: true },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, 'Date de autentificare incorecte sau cont dezactivat.');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Date de autentificare incorecte.');
    }

    const token = signAuthToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      locationId: user.locationId,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        qrToken: user.qrToken,
        avatarUrl: user.avatarUrl ?? null,
        locationId: user.locationId,
        locationName: user.location?.name ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/notifications', authenticateJWT, async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/notifications/read', authenticateJWT, async (req, res, next) => {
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

authRouter.get('/me', authenticateJWT, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      include: { location: true },
    });
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      qrToken: user.qrToken,
      avatarUrl: user.avatarUrl ?? null,
      locationId: user.locationId,
      locationName: user.location?.name ?? null,
    });
  } catch (err) {
    next(err);
  }
});

const updateAccountSchema = z.object({
  name: z.string().trim().min(2, 'Numele trebuie să conțină minim 2 caractere.').optional(),
  email: z.string().trim().email('Adresă de email invalidă.').toLowerCase().optional(),
  phone: z.string().trim().min(8, 'Numărul de telefon este invalid.').optional(),
  avatarUrl: z.string().trim().optional().nullable(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(4, 'Noua parolă trebuie să aibă minim 4 caractere.').optional(),
});

authRouter.put('/profile', authenticateJWT, async (req, res, next) => {
  try {
    const data = updateAccountSchema.parse(req.body);
    const userId = req.user!.id;

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { location: true },
    });

    const isChangingSensitive =
      Boolean(data.newPassword) ||
      (Boolean(data.email) && data.email !== user.email) ||
      (Boolean(data.phone) && data.phone !== user.phone);

    if (isChangingSensitive) {
      if (!data.currentPassword) {
        throw new AppError(
          400,
          'Pentru a schimba datele de contact sau parola, introdu parola curentă.'
        );
      }
      const match = await bcrypt.compare(data.currentPassword, user.passwordHash);
      if (!match) {
        throw new AppError(400, 'Parola curentă introdusă este incorectă.');
      }
    }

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

    const updatedPasswordHash = data.newPassword
      ? await bcrypt.hash(data.newPassword, 10)
      : user.passwordHash;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name ?? user.name,
        email: data.email ?? user.email,
        phone: data.phone ?? user.phone,
        avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl || null : user.avatarUrl,
        passwordHash: updatedPasswordHash,
      },
      include: { location: true },
    });

    res.json({
      message: 'Modificările au fost salvate cu succes.',
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        role: updated.role,
        qrToken: updated.qrToken,
        avatarUrl: updated.avatarUrl ?? null,
        locationId: updated.locationId,
        locationName: updated.location?.name ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});
