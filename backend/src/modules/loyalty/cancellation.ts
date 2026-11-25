export interface ActiveVoucherLotLink {
  voucherId: string;
  pointsFromThisLot: number;
}

export interface CancellationInput {
  transactionCreatedAt: Date;
  now: Date;
  reason: string;
  lotRemainingPoints: number;
  pointsToClawback: number;
  activeVouchersUsingLot: ActiveVoucherLotLink[];
}

export interface CancellationImpact {
  vouchersToInvalidate: string[];
  newLotRemainingPoints: number;
  addedDebtPoints: number;
}

const MAX_CANCELLATION_DAYS = 30;

/**
 * Computes proportional points to retract when a transaction is partially or fully refunded.
 */
export function computeProportionalClawback(
  originalPoints: number,
  originalEligibleAmount: number,
  refundAmount: number
): number {
  if (originalEligibleAmount <= 0 || refundAmount <= 0) return 0;
  const ratio = Math.min(1, refundAmount / originalEligibleAmount);
  return Math.round(originalPoints * ratio);
}

/**
 * Validates the 30-day cancellation window and mandatory reason, then determines
 * unused vouchers to invalidate and any negative balance shortfall (debtPoints).
 */
export function resolveCancellationImpact(input: CancellationInput): CancellationImpact {
  if (!input.reason || input.reason.trim().length === 0) {
    throw new Error('Anularea sau rambursarea necesită un motiv scris obligatoriu.');
  }

  const diffMs = input.now.getTime() - input.transactionCreatedAt.getTime();
  const maxMs = MAX_CANCELLATION_DAYS * 24 * 60 * 60 * 1000;
  if (diffMs > maxMs) {
    throw new Error('Tranzacția nu mai poate fi anulată după 30 zile de la creare.');
  }

  let availableInLot = input.lotRemainingPoints;
  const vouchersToInvalidate: string[] = [];

  for (const link of input.activeVouchersUsingLot) {
    if (availableInLot >= input.pointsToClawback) break;
    vouchersToInvalidate.push(link.voucherId);
    availableInLot += link.pointsFromThisLot;
  }

  if (availableInLot >= input.pointsToClawback) {
    return {
      vouchersToInvalidate,
      newLotRemainingPoints: availableInLot - input.pointsToClawback,
      addedDebtPoints: 0,
    };
  }

  const shortfall = input.pointsToClawback - availableInLot;
  return {
    vouchersToInvalidate,
    newLotRemainingPoints: 0,
    addedDebtPoints: shortfall,
  };
}
