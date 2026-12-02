import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { LedgerEventType, Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError, authenticateJWT, signAuthToken } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { grantPointsLotAndOffsetDebt, SIGNUP_BONUS_POINTS } from '../loyalty/service.js';
import { sendEmailSafely } from '../notifications/mailer.js';

export const authRouter = Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-login',
  message: 'Prea multe încercări de autentificare. Încearcă din nou în câteva minute.',
});

const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 8,
  keyPrefix: 'auth-register',
  message: 'Prea multe conturi create de pe această adresă. Încearcă mai târziu.',
});

const forgotPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'auth-forgot',
  message: 'Ai solicitat prea multe coduri de resetare. Așteaptă câteva minute.',
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-reset',
  message: 'Prea multe încercări de resetare parolă. Încearcă din nou mai târziu.',
});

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

authRouter.post('/register', registerLimiter, async (req, res, next) => {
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

authRouter.post('/login', loginLimiter, async (req, res, next) => {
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

    if (data.newPassword) {
      await sendPasswordChangedEmail(updated.name, updated.email);
    }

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

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Introdu adresa de email sau numărul de telefon.'),
});

const resetPasswordSchema = z.object({
  resetSessionToken: z.string().min(10, 'Sesiune de resetare invalidă.'),
  code: z.string().trim().length(6, 'Codul trebuie să aibă exact 6 cifre.'),
  newPassword: z.string().min(4, 'Parola nouă trebuie să aibă minim 4 caractere.'),
});

const RESET_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 15 * 60 * 1000;
const resetAttempts = new Map<string, { attempts: number; expiresAt: number }>();

function computeResetCodeHash(userId: string, jti: string, code: string): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`${userId}:${jti}:${code}`)
    .digest('hex');
}

function pruneExpiredResetAttempts(now: number): void {
  for (const [key, entry] of resetAttempts.entries()) {
    if (entry.expiresAt <= now) {
      resetAttempts.delete(key);
    }
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

async function sendPasswordChangedEmail(name: string, email: string | null | undefined): Promise<void> {
  if (!email || email.endsWith('@oaspete.poianaavrigului.ro')) {
    return;
  }
  const timestamp = new Date().toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest' });
  const body = [
    `Salut, ${name}!`,
    '',
    `Parola contului tău Club Fidelitate Poiana Avrigului & Green Garden a fost schimbată pe ${timestamp}.`,
    '',
    'Dacă ai făcut tu această modificare, nu este nevoie de nicio acțiune.',
    'Dacă nu recunoști această activitate, folosește imediat opțiunea „Am uitat parola” sau contactează recepția.',
  ].join('\n');

  await sendEmailSafely(
    email,
    'Confirmare schimbare parolă · Poiana Avrigului & Green Garden',
    body
  );
}

authRouter.post('/forgot-password', forgotPasswordLimiter, async (req, res, next) => {
  try {
    const { identifier } = forgotPasswordSchema.parse(req.body);
    const normalized = identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { phone: identifier }],
      },
    });

    if (!user || !user.isActive || !user.email || user.email.endsWith('@oaspete.poianaavrigului.ro')) {
      return res.json({
        ok: true,
        resetSessionToken: null,
        message:
          'Dacă există un cont activ cu o adresă de email reală, am trimis codul de resetare pe email.',
      });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const jti = crypto.randomBytes(16).toString('hex');
    const codeHash = computeResetCodeHash(user.id, jti, code);

    const resetSessionToken = jwt.sign(
      {
        purpose: 'PASSWORD_RESET',
        uid: user.id,
        jti,
        codeHash,
        ph: user.passwordHash.slice(0, 12),
      },
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const emailBody = [
      `Salut, ${user.name}!`,
      '',
      `Codul tău de resetare a parolei pentru Club Fidelitate Poiana Avrigului & Green Garden este:`,
      '',
      `    ${code}`,
      '',
      'Codul este valabil 15 minute. Dacă nu ai solicitat tu resetarea parolei, poți ignora acest mesaj.',
    ].join('\n');

    await sendEmailSafely(
      user.email,
      'Cod resetare parolă · Poiana Avrigului & Green Garden',
      emailBody
    );

    return res.json({
      ok: true,
      resetSessionToken,
      emailMasked: maskEmail(user.email),
      message: `Am trimis un cod de 6 cifre pe adresa ${maskEmail(user.email)}.`,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', resetPasswordLimiter, async (req, res, next) => {
  try {
    const data = resetPasswordSchema.parse(req.body);

    let payload: { purpose: string; uid: string; jti: string; codeHash: string; ph: string };
    try {
      payload = jwt.verify(data.resetSessionToken, env.JWT_SECRET) as {
        purpose: string;
        uid: string;
        jti: string;
        codeHash: string;
        ph: string;
      };
    } catch {
      throw new AppError(400, 'Codul sau sesiunea de resetare a expirat. Solicită un cod nou.');
    }

    if (payload.purpose !== 'PASSWORD_RESET' || !payload.jti) {
      throw new AppError(400, 'Token de resetare invalid.');
    }

    const now = Date.now();
    pruneExpiredResetAttempts(now);
    const attemptState = resetAttempts.get(payload.jti);
    if (attemptState && attemptState.attempts >= RESET_MAX_ATTEMPTS) {
      throw new AppError(429, 'Prea multe încercări greșite. Solicită un cod nou de resetare.');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.uid } });
    if (!user || !user.isActive || user.passwordHash.slice(0, 12) !== payload.ph) {
      throw new AppError(400, 'Acest cod de resetare a fost deja folosit sau nu mai este valabil.');
    }

    const providedHash = computeResetCodeHash(user.id, payload.jti, data.code.trim());
    const providedBuf = Buffer.from(providedHash, 'hex');
    const expectedBuf = Buffer.from(payload.codeHash, 'hex');
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      const nextAttempts = (attemptState?.attempts ?? 0) + 1;
      resetAttempts.set(payload.jti, { attempts: nextAttempts, expiresAt: now + RESET_TTL_MS });
      throw new AppError(400, 'Codul introdus este incorect. Verifică email-ul și încearcă din nou.');
    }

    resetAttempts.delete(payload.jti);

    const newHash = await bcrypt.hash(data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    await sendPasswordChangedEmail(user.name, user.email);

    return res.json({
      ok: true,
      message: 'Parola a fost schimbată cu succes! Te poți autentifica acum cu noua parolă.',
    });
  } catch (err) {
    next(err);
  }
});
