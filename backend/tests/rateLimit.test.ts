import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from '../src/middleware/rateLimit.js';

describe('Rate Limiter Security Middleware', () => {
  it('permite cererile până la limită și blochează cu 429 + Retry-After la depășire', async () => {
    const app = express();
    app.use(
      '/limited',
      createRateLimiter({
        windowMs: 60_000,
        max: 3,
        keyPrefix: 'test-limit',
        message: 'Prea multe cereri.',
      }),
      (_req, res) => res.json({ ok: true })
    );

    for (let i = 0; i < 3; i += 1) {
      const okRes = await request(app).get('/limited');
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await request(app).get('/limited');
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers['retry-after']).toBeDefined();
    expect(blockedRes.body.error).toBe('Prea multe cereri.');
  });

  it('resetează fereastra după expirarea windowMs', async () => {
    vi.useFakeTimers();
    try {
      const app = express();
      app.use(
        '/window',
        createRateLimiter({
          windowMs: 5_000,
          max: 1,
          keyPrefix: 'test-window',
          message: 'Blocat temporar.',
        }),
        (_req, res) => res.json({ ok: true })
      );

      expect((await request(app).get('/window')).status).toBe(200);
      expect((await request(app).get('/window')).status).toBe(429);

      vi.advanceTimersByTime(5_100);
      expect((await request(app).get('/window')).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});
