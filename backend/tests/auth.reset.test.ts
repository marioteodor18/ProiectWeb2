import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const INITIAL_PASSWORD_HASH = bcrypt.hashSync('parolaVeche1', 4);

const mockUser = {
  id: 'user-reset-1',
  name: 'Elena Popescu',
  email: 'elena@example.com',
  phone: '0740111222',
  passwordHash: INITIAL_PASSWORD_HASH,
  isActive: true,
};

let sentEmailBody = '';

vi.mock('../src/config/prisma.js', () => ({
  prisma: {
    user: {
      findFirst: vi.fn(async ({ where }: any) => {
        const orList = where?.OR ?? [];
        const matches = orList.some(
          (cond: any) =>
            (cond.email && cond.email === mockUser.email) ||
            (cond.phone && cond.phone === mockUser.phone)
        );
        return matches ? { ...mockUser } : null;
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === mockUser.id ? { ...mockUser } : null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        if (where?.id === mockUser.id && data?.passwordHash) {
          mockUser.passwordHash = data.passwordHash;
        }
        return { ...mockUser };
      }),
    },
  },
}));

vi.mock('../src/modules/notifications/mailer.js', () => ({
  sendEmailSafely: vi.fn(async (_to: string, _subject: string, body: string) => {
    sentEmailBody = body;
  }),
}));

import { authRouter } from '../src/modules/auth/routes.js';

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use((err: any, _req: any, res: any, _next: any) => {
    res.status(err.statusCode || 500).json({ error: err.message || 'Server error' });
  });
  return app;
}

describe('Forgot & Reset Password Flow', () => {
  beforeEach(() => {
    sentEmailBody = '';
    mockUser.passwordHash = INITIAL_PASSWORD_HASH;
  });

  it('generează resetSessionToken cu HMAC codeHash (nu SHA-256 simplu) și resetează parola cu codul valid', async () => {
    const app = createTestApp();

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: 'elena@example.com' });

    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.ok).toBe(true);
    expect(typeof forgotRes.body.resetSessionToken).toBe('string');

    const codeMatch = sentEmailBody.match(/\b(\d{6})\b/);
    expect(codeMatch).not.toBeNull();
    const code = codeMatch![1];

    const decoded = jwt.decode(forgotRes.body.resetSessionToken) as {
      codeHash: string;
      jti: string;
    };
    const plainSha256 = crypto.createHash('sha256').update(code).digest('hex');
    expect(decoded.codeHash).not.toBe(plainSha256);
    expect(decoded.jti).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      resetSessionToken: forgotRes.body.resetSessionToken,
      code,
      newPassword: 'parolaNoua123',
    });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.ok).toBe(true);
    expect(bcrypt.compareSync('parolaNoua123', mockUser.passwordHash)).toBe(true);
    expect(sentEmailBody).toContain('a fost schimbată');
  });

  it('blochează sesiunea cu 429 după 5 încercări greșite consecutive', async () => {
    const app = createTestApp();

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: '0740111222' });

    expect(forgotRes.status).toBe(200);
    const token = forgotRes.body.resetSessionToken as string;

    const codeMatch = sentEmailBody.match(/\b(\d{6})\b/);
    const validCode = codeMatch![1];
    const wrongCode = validCode === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post('/api/auth/reset-password').send({
        resetSessionToken: token,
        code: wrongCode,
        newPassword: 'parolaNoua123',
      });
      expect(res.status).toBe(400);
    }

    const blockedRes = await request(app).post('/api/auth/reset-password').send({
      resetSessionToken: token,
      code: validCode,
      newPassword: 'parolaNoua123',
    });
    expect(blockedRes.status).toBe(429);
  });
});
