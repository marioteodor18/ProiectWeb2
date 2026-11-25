export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD';

export interface TierStatus {
  tier: LoyaltyTier;
  discountPercent: number;
  nextTier: LoyaltyTier | null;
  pointsToNext: number;
}

export interface CampaignCandidate {
  id: string;
  name: string;
  multiplier: number;
  startDate: Date;
  endDate: Date;
  weekdaysOnly: boolean;
  locationId: string | null;
  isActive: boolean;
}

/**
 * Calculates loyalty points: 1 point per 10 lei spent, rounded down (floor),
 * multiplied by the active campaign multiplier (1 if no campaign applies).
 */
export function calculatePoints(eligibleAmount: number, campaignMultiplier = 1): number {
  if (eligibleAmount <= 0 || campaignMultiplier < 1) {
    return 0;
  }
  const basePoints = Math.floor(eligibleAmount / 10);
  return basePoints * campaignMultiplier;
}

/**
 * Selects the single highest-multiplier active campaign applicable to a location and date.
 * Simultaneous campaigns never stack (Î40).
 */
export function selectBestCampaign(
  campaigns: CampaignCandidate[],
  locationId: string,
  at: Date
): CampaignCandidate | null {
  const dayOfWeek = at.getUTCDay(); // 0 = Sun, 6 = Sat
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;

  const eligible = campaigns.filter((c) => {
    if (!c.isActive) return false;
    if (at < c.startDate || at > c.endDate) return false;
    if (c.locationId !== null && c.locationId !== locationId) return false;
    if (c.weekdaysOnly && !isWeekday) return false;
    return true;
  });

  if (eligible.length === 0) return null;
  return eligible.reduce((best, curr) => (curr.multiplier > best.multiplier ? curr : best));
}

/**
 * Computes loyalty tier from earned points over the trailing 12-month rolling window.
 * Bronze: 0-149 (0%), Silver: 150-499 (3%), Gold: 500+ (5%).
 */
export function calculateTier(earnedPointsLast12Months: number): TierStatus {
  const pts = Math.max(0, earnedPointsLast12Months);
  if (pts >= 500) {
    return { tier: 'GOLD', discountPercent: 5, nextTier: null, pointsToNext: 0 };
  }
  if (pts >= 150) {
    return { tier: 'SILVER', discountPercent: 3, nextTier: 'GOLD', pointsToNext: 500 - pts };
  }
  return { tier: 'BRONZE', discountPercent: 0, nextTier: 'SILVER', pointsToNext: 150 - pts };
}

/**
 * Adds exact calendar months, clamping to the end of the target month if needed
 * (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function addCalendarMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const targetMonth = result.getUTCMonth() + months;
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(targetMonth);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDayOfTargetMonth));
  return result;
}

/**
 * Checks whether a date falls in peak season (1 July – 31 August) or a configured legal holiday.
 * Normal weekends outside peak season are permitted.
 */
export function isPeakSeason(
  date: Date,
  holidayIsoDates: string[]
): { isPeak: boolean; reason?: string } {
  const month = date.getUTCMonth() + 1; // 1-12
  if (month === 7 || month === 8) {
    return {
      isPeak: true,
      reason: 'Voucherele nu pot fi utilizate în sezonul de vârf (1 iulie – 31 august).',
    };
  }

  const isoDay = date.toISOString().slice(0, 10);
  if (holidayIsoDates.includes(isoDay)) {
    return {
      isPeak: true,
      reason: 'Voucherele nu pot fi utilizate în zilele de sărbătoare legală.',
    };
  }

  return { isPeak: false };
}
