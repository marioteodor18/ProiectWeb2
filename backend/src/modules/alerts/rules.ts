export type AlertType =
  | 'DAILY_GUEST_LIMIT'
  | 'WEEKLY_STAFF_GUEST_PAIR'
  | 'HIGH_AMOUNT_PENDING';

export const AUTONOMOUS_APPROVAL_LIMIT_LEI = 1000;
export const DAILY_GUEST_ALERT_THRESHOLD = 5;
export const WEEKLY_STAFF_GUEST_ALERT_THRESHOLD = 5;

/**
 * Evaluates whether a purchase needs manager approval (>1000 lei) and which non-blocking
 * anti-fraud alerts should be emitted (Î43–Î46).
 */
export function evaluateTransactionApprovalAndAlerts(params: {
  eligibleAmount: number;
  dailyGuestLocationCountIncludingCurrent: number;
  weeklyStaffGuestCountIncludingCurrent: number;
}): { requiresManagerApproval: boolean; alerts: AlertType[] } {
  const alerts: AlertType[] = [];
  const requiresManagerApproval = params.eligibleAmount > AUTONOMOUS_APPROVAL_LIMIT_LEI;

  if (requiresManagerApproval) {
    alerts.push('HIGH_AMOUNT_PENDING');
  }
  if (params.dailyGuestLocationCountIncludingCurrent >= DAILY_GUEST_ALERT_THRESHOLD) {
    alerts.push('DAILY_GUEST_LIMIT');
  }
  if (params.weeklyStaffGuestCountIncludingCurrent >= WEEKLY_STAFF_GUEST_ALERT_THRESHOLD) {
    alerts.push('WEEKLY_STAFF_GUEST_PAIR');
  }

  return { requiresManagerApproval, alerts };
}
