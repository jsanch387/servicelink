import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

import { APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND } from '../server/appointmentHubDepositCheckoutKind';
import { applyAppointmentHubDepositCheckoutCompleted } from '../server/applyAppointmentHubDepositCheckoutCompleted';
import { refundBookingOnlinePayment } from '@/features/availability/booking/server/refundBookingOnlinePayment';
import { notifyAppointmentHubDepositPaid } from '../server/notifyAppointmentHubDepositPaid';
import { notifyOwnerAppointmentDepositPaid } from '../server/notifyOwnerAppointmentDepositPaid';

vi.mock('../server/notifyAppointmentHubDepositPaid', () => ({
  notifyAppointmentHubDepositPaid: vi.fn(async () => undefined),
}));

vi.mock('../server/notifyOwnerAppointmentDepositPaid', () => ({
  notifyOwnerAppointmentDepositPaid: vi.fn(async () => undefined),
}));

vi.mock(
  '@/features/availability/booking/server/refundBookingOnlinePayment',
  () => ({
    refundBookingOnlinePayment: vi.fn(async () => ({
      ok: true,
      refundId: 're_1',
      amountCents: 5000,
      status: 'succeeded',
      paymentIntentId: 'pi_1',
    })),
  })
);

beforeEach(() => {
  vi.mocked(notifyAppointmentHubDepositPaid).mockClear();
  vi.mocked(notifyOwnerAppointmentDepositPaid).mockClear();
  vi.mocked(refundBookingOnlinePayment).mockClear();
});

function makeSession(
  overrides?: Partial<Stripe.Checkout.Session>
): Stripe.Checkout.Session {
  return {
    id: 'cs_test_hub_1',
    amount_total: 5000,
    payment_status: 'paid',
    metadata: {
      kind: APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND,
      bookingId: 'book_1',
      businessId: 'biz_1',
      hubCode: 'AbCdEfGh1234',
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function makeSupabase(opts: {
  row?: Record<string, unknown> | null;
  bookingStatus?: string;
  updateError?: { message: string } | null;
  updatedRows?: Array<{ booking_id: string }> | null;
}) {
  const updates: Record<string, unknown>[] = [];
  const from = vi.fn((table: string) => ({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data:
            table === 'bookings'
              ? { status: opts.bookingStatus ?? 'confirmed' }
              : opts.row === undefined
                ? null
                : opts.row,
          error: null,
        }),
      }),
    }),
    update: vi.fn((payload: Record<string, unknown>) => {
      updates.push(payload);
      return {
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({
              data:
                opts.updatedRows === undefined
                  ? [{ booking_id: 'book_1' }]
                  : opts.updatedRows,
              error: opts.updateError ?? null,
            }),
          }),
        }),
      };
    }),
  }));

  return { supabase: { from } as never, updates };
}

const awaitingDeposit = {
  booking_id: 'book_1',
  business_id: 'biz_1',
  payment_status: 'awaiting_payment',
  total_amount_cents: 77900,
  remaining_amount_cents: 77900,
  required_online_amount_cents: 5000,
  paid_online_amount_cents: 0,
};

describe('applyAppointmentHubDepositCheckoutCompleted', () => {
  it('ignores checkout sessions that are not hub deposits', async () => {
    const { supabase, updates } = makeSupabase({ row: null });
    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      session: makeSession({ metadata: { kind: 'customer_invoice' } }),
    });

    expect(result).toEqual({
      handled: false,
      reason: 'not_appointment_hub_deposit',
    });
    expect(updates).toHaveLength(0);
  });

  it('marks the existing deposit paid when the amount matches', async () => {
    const { supabase, updates } = makeSupabase({ row: awaitingDeposit });

    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      eventId: 'evt_1',
      session: makeSession(),
    });

    expect(result).toEqual({ handled: true });
    expect(updates[0]).toMatchObject({
      payment_status: 'deposit_paid',
      paid_online_amount_cents: 5000,
      remaining_amount_cents: 72900,
      last_checkout_session_id: 'cs_test_hub_1',
    });
    expect(refundBookingOnlinePayment).not.toHaveBeenCalled();
    expect(notifyAppointmentHubDepositPaid).toHaveBeenCalledOnce();
    expect(notifyOwnerAppointmentDepositPaid).toHaveBeenCalledOnce();
  });

  it('does not mark paid when checkout is still unpaid', async () => {
    const { supabase, updates } = makeSupabase({ row: awaitingDeposit });

    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      session: makeSession({ payment_status: 'unpaid' }),
    });

    expect(result).toEqual({ handled: true });
    expect(updates).toHaveLength(0);
  });

  it('does not mark paid when the amount does not match', async () => {
    const { supabase, updates } = makeSupabase({ row: awaitingDeposit });

    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      session: makeSession({ amount_total: 100 }),
    });

    expect(result).toEqual({ handled: true });
    expect(updates).toHaveLength(0);
  });

  it('does not notify when another writer already marked the deposit paid', async () => {
    const { supabase } = makeSupabase({
      row: awaitingDeposit,
      updatedRows: [],
    });

    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      session: makeSession(),
    });

    expect(result).toEqual({ handled: true });
    expect(notifyAppointmentHubDepositPaid).not.toHaveBeenCalled();
    expect(notifyOwnerAppointmentDepositPaid).not.toHaveBeenCalled();
  });

  it('refunds a deposit that lands after the visit was cancelled', async () => {
    const { supabase, updates } = makeSupabase({
      row: awaitingDeposit,
      bookingStatus: 'cancelled',
    });

    const result = await applyAppointmentHubDepositCheckoutCompleted(supabase, {
      session: makeSession({ payment_intent: 'pi_late' }),
    });

    expect(result).toEqual({ handled: true });
    expect(updates).toHaveLength(0);
    expect(refundBookingOnlinePayment).toHaveBeenCalledWith(
      supabase,
      expect.objectContaining({
        bookingId: 'book_1',
        amountCents: 5000,
        storedPaymentIntentId: 'pi_late',
      })
    );
    expect(notifyAppointmentHubDepositPaid).not.toHaveBeenCalled();
  });
});
