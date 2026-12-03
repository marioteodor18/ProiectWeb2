export interface CohortRow {
  cohortMonth: string; // YYYY-MM
  size: number;
  retention: Array<{
    monthOffset: number;
    guestsCount: number;
    percent: number;
  }>;
}

function monthIndex(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + (m - 1);
}

/**
 * Computes monthly retention cohorts from approved visit transactions.
 * Each guest belongs to the cohort of their first visit month (YYYY-MM).
 */
export function computeCohortRetention(
  visits: Array<{ guestId: string; createdAt: Date }>,
  now: Date = new Date()
): CohortRow[] {
  const guestMonths = new Map<string, Set<string>>();
  for (const v of visits) {
    const ym = v.createdAt.toISOString().slice(0, 7);
    if (!guestMonths.has(v.guestId)) guestMonths.set(v.guestId, new Set());
    guestMonths.get(v.guestId)!.add(ym);
  }

  const cohortsMap = new Map<string, Array<Set<string>>>();
  for (const months of guestMonths.values()) {
    const sorted = Array.from(months).sort();
    const firstMonth = sorted[0];
    if (!cohortsMap.has(firstMonth)) cohortsMap.set(firstMonth, []);
    cohortsMap.get(firstMonth)!.push(months);
  }

  const currentYm = now.toISOString().slice(0, 7);
  const currentIdx = monthIndex(currentYm);

  const cohortMonths = Array.from(cohortsMap.keys()).sort().slice(-6);

  return cohortMonths.map((cohortMonth) => {
    const members = cohortsMap.get(cohortMonth)!;
    const size = members.length;
    const startIdx = monthIndex(cohortMonth);
    const maxOffset = Math.min(5, Math.max(0, currentIdx - startIdx));

    const retention: CohortRow['retention'] = [];
    for (let offset = 0; offset <= maxOffset; offset += 1) {
      const targetIdx = startIdx + offset;
      const targetYear = Math.floor(targetIdx / 12);
      const targetMonth = String((targetIdx % 12) + 1).padStart(2, '0');
      const targetYm = `${targetYear}-${targetMonth}`;

      const guestsCount = members.filter((m) => m.has(targetYm)).length;
      const percent = size > 0 ? Math.round((guestsCount / size) * 100) : 0;
      retention.push({ monthOffset: offset, guestsCount, percent });
    }

    return { cohortMonth, size, retention };
  });
}
