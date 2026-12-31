import { attachApprovedRequestDeposit } from '@/features/availability/booking/server/attachApprovedRequestDeposit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const paymentSettingsOf = vi.hoisted(() => vi.fn());
const assertOwnerCreateDepositReady = vi.hoisted(() => vi.fn());

vi.mock('@/features/payments/server/paymentSettingsQuery', () => ({
  paymentSettingsOf,
}));

vi.mock(
  '@/features/availability/booking/server/assertOwnerCreateDepositReady',
  () => ({
    assertOwnerCreateDepositReady,
  })
);

function settingsChain(data: Record<string, unknown> | null) {
  return {
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn(async () => ({ data, error: null })),
      })),
    })),
  };
}

function paymentClient(options: {
  payment?: Record<string, unknown> | null;
  updateError?: { code: string } | null;
}) {
  const updateEqBusiness = vi.fn(async () => ({
    error: options.updateError ?? null,
  }));
  const updateEqBooking = vi.fn(() => ({ eq: updateEqBusiness }));
  const update = vi.fn(() => ({ eq: updateEqBooking }));
  return {
    update,
    from: vi.fn((table: string) => {
      if (table !== 'booking_payments') throw new Error(table);
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: options.payment ?? null,
              error: null,
            })),
          })),
        })),
        update,
      };
    }),
  };
}

describe('attachApprovedRequestDeposit', () => {
  beforeEach(() => {
    paymentSettingsOf.mockReset();
    assertOwnerCreateDepositReady.mockReset();
    assertOwnerCreateDepositReady.mockResolvedValue({ ok: true });
  });

  it('writes the shop deposit onto an approved request', async () => {
    paymentSettingsOf.mockReturnValue(
      settingsChain({
        payments_enabled: true,
        deposits_enabled: true,
        deposit_type: 'fixed',
        deposit_value: 1000,
        currency: 'usd',
      })
    );
    const supabase = paymentClient({
      payment: {
        payment_method_selected: 'none',
        total_amount_cents: 8755,
        required_online_amount_cents: 0,
        paid_online_amount_cents: 0,
        currency: 'usd',
      },
    });

    const result = await attachApprovedRequestDeposit(supabase as never, {
      businessId: 'biz-1',
      bookingId: 'booking-1',
    });

    expect(result).toEqual({
      depositType: 'fixed',
      depositValue: 1000,
      depositCents: 1000,
      totalCents: 8755,
      currency: 'usd',
    });
    expect(supabase.update).toHaveBeenCalledWith({
      payment_status: 'awaiting_payment',
      payment_method_selected: 'none',
      required_online_amount_cents: 1000,
      deposit_type: 'fixed',
      deposit_value: 1000,
    });
  });

  it('skips when deposits are off', async () => {
    paymentSettingsOf.mockReturnValue(
      settingsChain({
        payments_enabled: true,
        deposits_enabled: false,
        deposit_type: 'fixed',
        deposit_value: 1000,
      })
    );
    const supabase = paymentClient({
      payment: {
        payment_method_selected: 'none',
        total_amount_cents: 8755,
        required_online_amount_cents: 0,
        paid_online_amount_cents: 0,
      },
    });

    await expect(
      attachApprovedRequestDeposit(supabase as never, {
        businessId: 'biz-1',
        bookingId: 'booking-1',
      })
    ).resolves.toBeNull();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('skips when Stripe is not ready', async () => {
    paymentSettingsOf.mockReturnValue(
      settingsChain({
        payments_enabled: true,
        deposits_enabled: true,
        deposit_type: 'percent',
        deposit_value: 20,
      })
    );
    assertOwnerCreateDepositReady.mockResolvedValue({
      ok: false,
      error: 'Finish Stripe setup before requiring a deposit.',
    });
    const supabase = paymentClient({
      payment: {
        payment_method_selected: 'none',
        total_amount_cents: 8755,
        required_online_amount_cents: 0,
        paid_online_amount_cents: 0,
      },
    });

    await expect(
      attachApprovedRequestDeposit(supabase as never, {
        businessId: 'biz-1',
        bookingId: 'booking-1',
      })
    ).resolves.toBeNull();
    expect(supabase.update).not.toHaveBeenCalled();
  });
});
