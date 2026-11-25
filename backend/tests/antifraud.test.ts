import { describe, it, expect } from 'vitest';
import { evaluateTransactionApprovalAndAlerts } from '../src/modules/alerts/rules.js';

describe('Manager Approval (>1000 lei) & Anti-Fraud Alert Rules (Î43–Î46)', () => {
  it('approves autonomously up to 1000 lei and requires manager approval above 1000 lei', () => {
    const ok = evaluateTransactionApprovalAndAlerts({
      eligibleAmount: 1000,
      dailyGuestLocationCountIncludingCurrent: 1,
      weeklyStaffGuestCountIncludingCurrent: 1,
    });
    expect(ok.requiresManagerApproval).toBe(false);
    expect(ok.alerts).toEqual([]);

    const high = evaluateTransactionApprovalAndAlerts({
      eligibleAmount: 1001,
      dailyGuestLocationCountIncludingCurrent: 1,
      weeklyStaffGuestCountIncludingCurrent: 1,
    });
    expect(high.requiresManagerApproval).toBe(true);
    expect(high.alerts).toContain('HIGH_AMOUNT_PENDING');
  });

  it('triggers non-blocking alerts at 5th grant/day/guest/location and 5th grant/week same staff+guest', () => {
    const flagged = evaluateTransactionApprovalAndAlerts({
      eligibleAmount: 200,
      dailyGuestLocationCountIncludingCurrent: 5,
      weeklyStaffGuestCountIncludingCurrent: 5,
    });

    expect(flagged.requiresManagerApproval).toBe(false);
    expect(flagged.alerts).toEqual(
      expect.arrayContaining(['DAILY_GUEST_LIMIT', 'WEEKLY_STAFF_GUEST_PAIR'])
    );
  });
});
