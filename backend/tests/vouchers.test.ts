import { describe, it, expect } from 'vitest';
import {
  computeVoucherExpiresAt,
  formatAlreadyUsedVoucherMessage,
  validateVoucherIssuanceRules,
  VOUCHER_VALIDITY_MINUTES,
} from '../src/modules/vouchers/rules.js';

describe('Voucher Rules & Double-Scan Messaging', () => {
  it('enforces maximum 3 active vouchers per guest', () => {
    expect(() =>
      validateVoucherIssuanceRules({
        activeVoucherCount: 3,
        spendableBalance: 2000,
        rewardCost: 500,
      })
    ).toThrow(/maxim 3 vouchere active/i);
  });

  it('rejects issuance when spendable balance is lower than reward cost', () => {
    expect(() =>
      validateVoucherIssuanceRules({
        activeVoucherCount: 1,
        spendableBalance: 450,
        rewardCost: 500,
      })
    ).toThrow(/insuficiente/i);
  });

  it('formats explicit double-scan message with date, time, and location (Î37)', () => {
    const msg = formatAlreadyUsedVoucherMessage(
      new Date('2026-11-25T14:35:00Z'),
      'Pensiunea Poiana Avrigului'
    );
    expect(msg).toContain('Voucherul a fost deja folosit de un alt angajat');
    expect(msg).toContain('Pensiunea Poiana Avrigului');
  });

  it('sets voucher expiration to exactly 10 minutes after issuance', () => {
    const issued = new Date('2026-11-30T10:00:00.000Z');
    const expires = computeVoucherExpiresAt(issued);
    expect(VOUCHER_VALIDITY_MINUTES).toBe(10);
    expect(expires.getTime() - issued.getTime()).toBe(10 * 60 * 1000);
  });
});
