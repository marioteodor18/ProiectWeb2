import { describe, it, expect } from 'vitest';
import { allocateFifoLots, processLotExpirationsAndWarnings } from '../src/modules/loyalty/fifo.js';

describe('FIFO Consumption, Lot Expiration (12 months) & 30-day Warnings', () => {
  it('consumes oldest non-expired lots first (FIFO)', () => {
    const now = new Date('2026-08-01T12:00:00Z');
    const lots = [
      { id: 'lot-apr', remainingPoints: 300, earnedAt: new Date('2026-04-01'), expiresAt: new Date('2027-04-01') },
      { id: 'lot-jan', remainingPoints: 500, earnedAt: new Date('2026-01-10'), expiresAt: new Date('2027-01-10') },
      { id: 'lot-jul', remainingPoints: 800, earnedAt: new Date('2026-07-05'), expiresAt: new Date('2027-07-05') },
    ];

    const allocations = allocateFifoLots(lots, 650, now);
    expect(allocations).toEqual([
      { lotId: 'lot-jan', points: 500 },
      { lotId: 'lot-apr', points: 150 },
    ]);
  });

  it('throws if active non-expired points are insufficient', () => {
    const now = new Date('2026-08-01T12:00:00Z');
    const lots = [
      { id: 'lot-expired', remainingPoints: 500, earnedAt: new Date('2025-01-01'), expiresAt: new Date('2026-01-01') },
      { id: 'lot-active', remainingPoints: 200, earnedAt: new Date('2026-05-01'), expiresAt: new Date('2027-05-01') },
    ];

    expect(() => allocateFifoLots(lots, 500, now)).toThrow(/insuficiente/i);
  });

  it('expires only the January lot next January while keeping April and July lots active (Î27 example)', () => {
    const checkDate = new Date('2027-01-16T00:00:00Z');
    const lots = [
      { id: 'lot-jan', remainingPoints: 50, earnedAt: new Date('2026-01-15'), expiresAt: new Date('2027-01-15'), expiryNotified30d: true, expiredProcessed: false },
      { id: 'lot-apr', remainingPoints: 30, earnedAt: new Date('2026-04-10'), expiresAt: new Date('2027-04-10'), expiryNotified30d: false, expiredProcessed: false },
      { id: 'lot-jul', remainingPoints: 80, earnedAt: new Date('2026-07-10'), expiresAt: new Date('2027-07-10'), expiryNotified30d: false, expiredProcessed: false },
    ];

    const result = processLotExpirationsAndWarnings(lots, checkDate);
    expect(result.expiredLots.map((l) => l.id)).toEqual(['lot-jan']);
    expect(result.warning30dLots).toEqual([]);
  });

  it('flags lots expiring within 30 days for notification once', () => {
    const checkDate = new Date('2026-12-20T00:00:00Z');
    const lots = [
      { id: 'lot-jan', remainingPoints: 50, earnedAt: new Date('2026-01-15'), expiresAt: new Date('2027-01-15'), expiryNotified30d: false, expiredProcessed: false },
      { id: 'lot-apr', remainingPoints: 30, earnedAt: new Date('2026-04-10'), expiresAt: new Date('2027-04-10'), expiryNotified30d: false, expiredProcessed: false },
    ];

    const result = processLotExpirationsAndWarnings(lots, checkDate);
    expect(result.expiredLots).toEqual([]);
    expect(result.warning30dLots.map((l) => l.id)).toEqual(['lot-jan']);
  });

  it('skips expired lots during FIFO allocation even when they have remainingPoints > 0', () => {
    const now = new Date('2026-09-01T12:00:00Z');
    const lots = [
      { id: 'lot-expired', remainingPoints: 500, earnedAt: new Date('2025-08-01'), expiresAt: new Date('2026-08-01') },
      { id: 'lot-feb', remainingPoints: 120, earnedAt: new Date('2026-02-01'), expiresAt: new Date('2027-02-01') },
      { id: 'lot-jun', remainingPoints: 200, earnedAt: new Date('2026-06-01'), expiresAt: new Date('2027-06-01') },
    ];

    const allocations = allocateFifoLots(lots, 250, now);
    expect(allocations).toEqual([
      { lotId: 'lot-feb', points: 120 },
      { lotId: 'lot-jun', points: 130 },
    ]);
  });
});
