import { describe, it, expect } from 'vitest';
import { computeProportionalClawback, resolveCancellationImpact } from '../src/modules/loyalty/cancellation.js';

describe('Transaction Cancellation & Refund Rules (Î28–Î29)', () => {
  it('computes proportional points clawback for partial and full refunds', () => {
    expect(computeProportionalClawback(100, 1000, 1000)).toBe(100);
    expect(computeProportionalClawback(100, 1000, 500)).toBe(50);
    expect(computeProportionalClawback(80, 800, 250)).toBe(25);
  });

  it('rejects cancellation older than 30 days or without a written reason', () => {
    const createdAt = new Date('2026-10-01T10:00:00Z');
    const nowLate = new Date('2026-11-05T10:00:00Z'); // 35 days later

    expect(() =>
      resolveCancellationImpact({
        transactionCreatedAt: createdAt,
        now: nowLate,
        reason: 'Anulare client',
        lotRemainingPoints: 100,
        pointsToClawback: 100,
        activeVouchersUsingLot: [],
      })
    ).toThrow(/30 zile/i);

    expect(() =>
      resolveCancellationImpact({
        transactionCreatedAt: createdAt,
        now: new Date('2026-10-10T10:00:00Z'),
        reason: '   ',
        lotRemainingPoints: 100,
        pointsToClawback: 100,
        activeVouchersUsingLot: [],
      })
    ).toThrow(/motiv/i);
  });

  it('invalidates unused active vouchers linked to the lot before allowing negative debt balance', () => {
    const now = new Date('2026-10-10T10:00:00Z');
    const result = resolveCancellationImpact({
      transactionCreatedAt: new Date('2026-10-05T10:00:00Z'),
      now,
      reason: 'Anulare rezervare',
      lotRemainingPoints: 20, // 80 points were tied in an ACTIVE voucher
      pointsToClawback: 100,
      activeVouchersUsingLot: [{ voucherId: 'v-1', pointsFromThisLot: 80 }],
    });

    expect(result.vouchersToInvalidate).toEqual(['v-1']);
    expect(result.newLotRemainingPoints).toBe(0);
    expect(result.addedDebtPoints).toBe(0);
  });

  it('creates negative balance (debtPoints) when points were already spent in a USED voucher', () => {
    const now = new Date('2026-10-10T10:00:00Z');
    const result = resolveCancellationImpact({
      transactionCreatedAt: new Date('2026-10-05T10:00:00Z'),
      now,
      reason: 'Rambursare integrala',
      lotRemainingPoints: 0,
      pointsToClawback: 100,
      activeVouchersUsingLot: [], // voucher was already USED
    });

    expect(result.vouchersToInvalidate).toEqual([]);
    expect(result.newLotRemainingPoints).toBe(0);
    expect(result.addedDebtPoints).toBe(100);
  });
});
