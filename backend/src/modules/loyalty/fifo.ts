export interface FifoLotInput {
  id: string;
  remainingPoints: number;
  earnedAt: Date;
  expiresAt: Date;
}

export interface LotAllocation {
  lotId: string;
  points: number;
}

export interface ExpiryLotInput extends FifoLotInput {
  expiryNotified30d: boolean;
  expiredProcessed: boolean;
}

/**
 * Allocates points across active, non-expired lots in strict FIFO order (oldest earnedAt first).
 */
export function allocateFifoLots(
  lots: FifoLotInput[],
  pointsNeeded: number,
  now: Date
): LotAllocation[] {
  if (pointsNeeded <= 0) {
    throw new Error('Numărul de puncte trebuie să fie pozitiv.');
  }

  const activeLots = lots
    .filter((l) => l.remainingPoints > 0 && l.expiresAt > now)
    .sort((a, b) => a.earnedAt.getTime() - b.earnedAt.getTime());

  const totalAvailable = activeLots.reduce((sum, l) => sum + l.remainingPoints, 0);
  if (totalAvailable < pointsNeeded) {
    throw new Error(`Puncte insuficiente. Disponibil: ${totalAvailable}, necesar: ${pointsNeeded}.`);
  }

  const allocations: LotAllocation[] = [];
  let remainingToAllocate = pointsNeeded;

  for (const lot of activeLots) {
    if (remainingToAllocate === 0) break;
    const take = Math.min(lot.remainingPoints, remainingToAllocate);
    allocations.push({ lotId: lot.id, points: take });
    remainingToAllocate -= take;
  }

  return allocations;
}

/**
 * Separates lots that have expired as of `now` from lots entering the 30-day expiry warning window.
 */
export function processLotExpirationsAndWarnings(
  lots: ExpiryLotInput[],
  now: Date
): { expiredLots: ExpiryLotInput[]; warning30dLots: ExpiryLotInput[] } {
  const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const expiredLots: ExpiryLotInput[] = [];
  const warning30dLots: ExpiryLotInput[] = [];

  for (const lot of lots) {
    if (lot.remainingPoints <= 0 || lot.expiredProcessed) continue;

    if (lot.expiresAt <= now) {
      expiredLots.push(lot);
    } else if (!lot.expiryNotified30d && lot.expiresAt <= thirtyDaysAhead) {
      warning30dLots.push(lot);
    }
  }

  return { expiredLots, warning30dLots };
}
