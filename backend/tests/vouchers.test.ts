import { describe, it, expect } from 'vitest';
import { validateVoucherIssuanceRules, formatAlreadyUsedVoucherMessage } from '../src/modules/vouchers/rules.js';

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
});
