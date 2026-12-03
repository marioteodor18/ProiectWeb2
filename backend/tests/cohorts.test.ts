import { describe, expect, it } from 'vitest';
import { computeCohortRetention } from '../src/modules/owner/cohorts.js';

describe('Owner Cohort Retention Calculation', () => {
  it('grupează oaspeții după luna primei vizite și calculează procentele pe Luna 0, +1, +2', () => {
    const visits = [
      // Guest A: Oct + Nov + Dec
      { guestId: 'g1', createdAt: new Date('2026-10-05T12:00:00Z') },
      { guestId: 'g1', createdAt: new Date('2026-11-10T12:00:00Z') },
      { guestId: 'g1', createdAt: new Date('2026-12-01T12:00:00Z') },
      // Guest B: Oct only
      { guestId: 'g2', createdAt: new Date('2026-10-20T12:00:00Z') },
      // Guest C: Nov + Dec
      { guestId: 'g3', createdAt: new Date('2026-11-03T12:00:00Z') },
      { guestId: 'g3', createdAt: new Date('2026-12-02T12:00:00Z') },
    ];

    const cohorts = computeCohortRetention(visits, new Date('2026-12-03T00:00:00Z'));

    expect(cohorts).toHaveLength(2);

    expect(cohorts[0]).toEqual({
      cohortMonth: '2026-10',
      size: 2,
      retention: [
        { monthOffset: 0, guestsCount: 2, percent: 100 },
        { monthOffset: 1, guestsCount: 1, percent: 50 },
        { monthOffset: 2, guestsCount: 1, percent: 50 },
      ],
    });

    expect(cohorts[1]).toEqual({
      cohortMonth: '2026-11',
      size: 1,
      retention: [
        { monthOffset: 0, guestsCount: 1, percent: 100 },
        { monthOffset: 1, guestsCount: 1, percent: 100 },
      ],
    });
  });
});
