import { describe, expect, it, vi, beforeEach } from 'vitest';
import { VoucherStatus } from '@prisma/client';

const state = {
  voucher: {
    id: 'voucher-1',
    code: 'PW2-TEST-9999',
    status: VoucherStatus.ACTIVE as VoucherStatus,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    usedAt: null as Date | null,
    usedLocationId: null as string | null,
    usedByStaffId: null as string | null,
    reward: { title: 'Desert gratuit', discountAmount: null },
    guest: { id: 'guest-1', name: 'Elena Ionescu', phone: '0740123456' },
    usedLocation: null as { name: string } | null,
  },
};

vi.mock('../src/config/prisma.js', () => {
  const tx = {
    holidayDate: {
      findMany: vi.fn(async () => []),
    },
    voucher: {
      findUnique: vi.fn(async () => ({
        ...state.voucher,
        usedLocation: state.voucher.usedLocationId
          ? { name: 'Green Garden Avrig' }
          : null,
      })),
      updateMany: vi.fn(async ({ where, data }: any) => {
        // Atomic check-and-set simulation
        await new Promise((r) => setTimeout(r, 15));
        if (
          state.voucher.id === where.id &&
          state.voucher.status === where.status &&
          state.voucher.expiresAt > where.expiresAt.gt
        ) {
          state.voucher.status = data.status;
          state.voucher.usedAt = data.usedAt;
          state.voucher.usedLocationId = data.usedLocationId;
          state.voucher.usedByStaffId = data.usedByStaffId;
          state.voucher.usedLocation = { name: 'Green Garden Avrig' };
          return { count: 1 };
        }
        return { count: 0 };
      }),
    },
    location: {
      findUnique: vi.fn(async () => ({ id: 'loc-2', name: 'Green Garden Avrig' })),
    },
  };

  return {
    prisma: {
      $transaction: vi.fn(async (cb: any) => cb(tx)),
    },
  };
});

import { redeemVoucherAtPOS } from '../src/modules/vouchers/service.js';

describe('Voucher Concurrent Redemption Protection', () => {
  beforeEach(() => {
    state.voucher.status = VoucherStatus.ACTIVE;
    state.voucher.usedAt = null;
    state.voucher.usedLocationId = null;
    state.voucher.usedByStaffId = null;
    state.voucher.usedLocation = null;
    state.voucher.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  });

  it('allows only one redemption when two POS scans happen simultaneously', async () => {
    const [res1, res2] = await Promise.allSettled([
      redeemVoucherAtPOS({
        code: 'PW2-TEST-9999',
        staffId: 'staff-1',
        locationId: 'loc-2',
      }),
      redeemVoucherAtPOS({
        code: 'PW2-TEST-9999',
        staffId: 'staff-2',
        locationId: 'loc-2',
      }),
    ]);

    const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.statusCode).toBe(409);
    expect(rejected[0].reason.message).toContain('Voucherul a fost deja folosit');
  });
});
