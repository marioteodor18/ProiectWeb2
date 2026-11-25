import { describe, it, expect } from 'vitest';
import {
  calculatePoints,
  selectBestCampaign,
  calculateTier,
  addCalendarMonths,
  isPeakSeason,
} from '../src/modules/loyalty/rules.js';

describe('Loyalty Core Rules (Pensiunea Poiana Avrigului & Green Garden)', () => {
  it('calculates 1 point per 10 lei rounded down (floor)', () => {
    expect(calculatePoints(87, 1)).toBe(8);
    expect(calculatePoints(100, 1)).toBe(10);
    expect(calculatePoints(9.99, 1)).toBe(0);
    expect(calculatePoints(1000, 1)).toBe(100);
    // Double points campaign applies multiplier after floor per 10 lei
    expect(calculatePoints(87, 2)).toBe(16);
  });

  it('never stacks simultaneous campaigns and picks the highest multiplier', () => {
    const now = new Date('2026-11-18T12:00:00Z'); // Wednesday (weekday)
    const campaigns = [
      {
        id: 'c1',
        name: 'Extrasezon 2x',
        multiplier: 2,
        startDate: new Date('2026-11-01T00:00:00Z'),
        endDate: new Date('2026-11-30T23:59:59Z'),
        weekdaysOnly: false,
        locationId: null,
        isActive: true,
      },
      {
        id: 'c2',
        name: 'Promo Mijloc de Săptămână 3x',
        multiplier: 3,
        startDate: new Date('2026-11-10T00:00:00Z'),
        endDate: new Date('2026-11-25T23:59:59Z'),
        weekdaysOnly: true,
        locationId: 'loc-poiana',
        isActive: true,
      },
    ];

    const best = selectBestCampaign(campaigns, 'loc-poiana', now);
    expect(best?.id).toBe('c2');
    expect(best?.multiplier).toBe(3);

    // Other location doesn't match c2, falls back to c1
    const bestGreen = selectBestCampaign(campaigns, 'loc-green', now);
    expect(bestGreen?.id).toBe('c1');
    expect(bestGreen?.multiplier).toBe(2);
  });

  it('computes Bronze, Silver (3%), and Gold (5%) tiers from 12-month earned points', () => {
    expect(calculateTier(0)).toEqual({ tier: 'BRONZE', discountPercent: 0, nextTier: 'SILVER', pointsToNext: 150 });
    expect(calculateTier(149)).toEqual({ tier: 'BRONZE', discountPercent: 0, nextTier: 'SILVER', pointsToNext: 1 });
    expect(calculateTier(150)).toEqual({ tier: 'SILVER', discountPercent: 3, nextTier: 'GOLD', pointsToNext: 350 });
    expect(calculateTier(499)).toEqual({ tier: 'SILVER', discountPercent: 3, nextTier: 'GOLD', pointsToNext: 1 });
    expect(calculateTier(500)).toEqual({ tier: 'GOLD', discountPercent: 5, nextTier: null, pointsToNext: 0 });
  });

  it('computes exact calendar-month expiration dates (12 months for points, 6 months for vouchers)', () => {
    const earned = new Date('2026-01-15T10:30:00Z');
    const exp12 = addCalendarMonths(earned, 12);
    expect(exp12.toISOString().slice(0, 10)).toBe('2027-01-15');

    const exp6 = addCalendarMonths(earned, 6);
    expect(exp6.toISOString().slice(0, 10)).toBe('2026-07-15');
  });

  it('blocks vouchers during peak season (1 Jul - 31 Aug and legal holidays) while allowing normal weekends', () => {
    const holidays = ['2026-12-25', '2026-12-26', '2027-01-01'];

    // July 15 -> peak season
    expect(isPeakSeason(new Date('2026-07-15T12:00:00Z'), holidays)).toEqual({
      isPeak: true,
      reason: expect.stringContaining('sezon'),
    });

    // August 31 -> peak season
    expect(isPeakSeason(new Date('2026-08-31T12:00:00Z'), holidays).isPeak).toBe(true);

    // Christmas -> legal holiday
    expect(isPeakSeason(new Date('2026-12-25T12:00:00Z'), holidays).isPeak).toBe(true);

    // Saturday in October -> allowed!
    expect(isPeakSeason(new Date('2026-10-17T12:00:00Z'), holidays).isPeak).toBe(false);
  });
});
