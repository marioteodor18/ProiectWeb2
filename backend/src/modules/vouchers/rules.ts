export const MAX_ACTIVE_VOUCHERS_PER_GUEST = 3;
export const VOUCHER_VALIDITY_MINUTES = 10;

/**
 * Computes voucher expiration timestamp (10 minutes from issuance).
 */
export function computeVoucherExpiresAt(issuedAt: Date): Date {
  return new Date(issuedAt.getTime() + VOUCHER_VALIDITY_MINUTES * 60 * 1000);
}

/**
 * Validates guest eligibility to generate a new reward voucher.
 */
export function validateVoucherIssuanceRules(params: {
  activeVoucherCount: number;
  spendableBalance: number;
  rewardCost: number;
}): void {
  if (params.activeVoucherCount >= MAX_ACTIVE_VOUCHERS_PER_GUEST) {
    throw new Error(
      `Poți avea maxim ${MAX_ACTIVE_VOUCHERS_PER_GUEST} vouchere active simultan.`
    );
  }
  if (params.spendableBalance < params.rewardCost) {
    throw new Error(
      `Puncte insuficiente pentru această recompensă. Sold: ${params.spendableBalance}, necesar: ${params.rewardCost}.`
    );
  }
}

/**
 * Formats the explicit Romanian conflict message when a voucher is scanned a second time (Î37).
 */
export function formatAlreadyUsedVoucherMessage(usedAt: Date, locationName: string): string {
  const datePart = usedAt.toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' });
  const timePart = usedAt.toLocaleTimeString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Voucherul a fost deja folosit de un alt angajat la data ${datePart}, ora ${timePart}, în locația ${locationName}.`;
}
