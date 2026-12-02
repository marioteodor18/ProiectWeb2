import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { prisma } from './config/prisma.js';
import { errorHandler } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { authRouter } from './modules/auth/routes.js';
import { guestRouter } from './modules/guest/routes.js';
import { managerRouter } from './modules/manager/routes.js';
import { ownerRouter } from './modules/owner/routes.js';
import { staffRouter } from './modules/staff/routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 2);
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(
    '/api',
    createRateLimiter({
      windowMs: 60 * 1000,
      max: 120,
      keyPrefix: 'api-global',
      message: 'Prea multe cereri într-un timp scurt. Încearcă din nou în câteva secunde.',
    })
  );

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', service: 'proiectweb2-backend', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'disconnected' });
    }
  });

  app.get('/api/locations', async (_req, res, next) => {
    try {
      const locations = await prisma.location.findMany({ orderBy: { name: 'asc' } });
      res.json({ locations });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/guest', guestRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/manager', managerRouter);
  app.use('/api/owner', ownerRouter);

  app.use(errorHandler);
  return app;
}
