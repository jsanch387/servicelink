import { handleJobCompletedAction } from '@/features/availability/booking/server/handleJobCompletedAction';
import { JOB_COMPLETED_CLIENT_ERROR } from '@/features/availability/booking/server/parseJobCompletedBody';
import { persistJobCompletedTransaction } from '@/features/availability/booking/server/persistJobCompletedTransaction';
import { resolveTapToPayBookingContext } from '@/features/availability/booking/server/resolveTapToPayBookingContext';
import { verifyTapToPayPaymentIntent } from '@/features/availability/booking/server/verifyTapToPayPaymentIntent';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/libs/supabase/admin', () => ({
  createSupabaseAdminClient: () => adminClient(),
}));

vi.mock('@/server/rateLimit/ownerSmsSendRateLimit', () => ({
  assertOwnerSmsSendRateLimits: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock(
  '@/features/availability/booking/server/persistJobCompletedTransaction',
  () => ({
    persistJobCompletedTransaction: vi.fn(),
  })
);

vi.mock(
  '@/features/availability/booking/server/verifyTapToPayPaymentIntent',
  () => ({
    verifyTapToPayPaymentIntent: vi.fn(),
  })
);

vi.mock(
  '@/features/availability/booking/server/resolveTapToPayBookingContext',
  () => ({
    resolveTapToPayBookingContext: vi.fn(),
  })
);

vi.mock(
  '@/features/availability/booking/server/storeBookingTapToPayStripeFee',
  () => ({
    storeBookingTapToPayStripeFeeIfReported: vi.fn(),
  })
);

let paymentRow: Record<string, unknown> | null = {
  paid_online_amount_cents: 0,
  tax_cents: 0,
  tax_rate_bps: 0,
};

let bookingRow: Record<string, unknown> = {};

function adminClient() {
  return {
    from: (table: string) => {
      const data = table === 'booking_payments' ? paymentRow : null;
      const result = { data, error: null as null };
      const chain: Record<string, unknown> = {};
      const self = () => chain;
      chain.select = self;
      chain.eq = self;
      chain.limit = self;
      chain.update = self;
      chain.insert = self;
      chain.maybeSingle = () => Promise.resolve(result);
      chain.then = (resolve: (value: typeof result) => unknown) =>
        Promise.resolve(result).then(resolve);
      return chain;
    },
  };
}

function makeAuthSupabase() {
  return {
    from: vi.fn((table: string) => {
      if (table === 'bookings') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({ data: bookingRow, error: null }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    }),
  };
}

function confirmedBooking(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 'booking-1',
    business_id: 'biz-1',
    status: 'confirmed',
    job_status: 'not_started',
    work_handoff_status: null,
    service_price_cents: 8755,
    addon_details: [],
    job_details: null,
    discount_source: null,
    discount_type: null,
    discount_value: null,
    discount_cents: null,
    ...overrides,
  };
}

function complete(rawBody: unknown) {
  return handleJobCompletedAction({
    request: new NextRequest('http://localhost/actions'),
    bookingId: 'booking-1',
    rawBody,
    auth: {
      user: { id: 'user-1' },
      supabase: makeAuthSupabase() as never,
    },
    business: { id: 'biz-1', business_name: 'Acme' },
    access: {
      userId: 'user-1',
      businessId: 'biz-1',
      isOwner: true,
      role: 'owner',
      permissions: [],
    },
  });
}

describe('handleJobCompletedAction offline tip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bookingRow = confirmedBooking();
    paymentRow = {
      paid_online_amount_cents: 0,
      tax_cents: 0,
      tax_rate_bps: 0,
    };
    vi.mocked(persistJobCompletedTransaction).mockResolvedValue({
      ok: true,
      response: {
        jobStatus: 'completed',
        bookingStatus: 'completed',
        workHandoffStatus: 'skipped',
        invoicePublicToken: 'inv-token',
        sms: { sent: false, messageId: null, reason: null },
        email: { sent: false, messageId: null, reason: null },
      },
    });
  });

  it.each(['cash', 'payment_app', 'other'] as const)(
    'completes %s when the door amount includes a 10 dollar tip on an 87.55 dollar job',
    async method => {
      const response = await complete({
        action: 'job_completed',
        sessionPayment: { method, amountCents: 9755 },
        tipCents: 1000,
      });

      expect(response.status).toBe(200);
      expect(persistJobCompletedTransaction).toHaveBeenCalledTimes(1);
      expect(persistJobCompletedTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          tipCents: 1000,
          body: expect.objectContaining({
            sessionFees: [],
            tipCents: 1000,
            sessionPayment: { method, amountCents: 9755 },
          }),
          amountDue: expect.objectContaining({
            adjustedTotalCents: 8755,
            subtotalCents: 8755,
            sessionFeeCents: 0,
            sessionPayCents: 8755,
            taxCents: 0,
            amountDueCents: 0,
          }),
        })
      );
    }
  );

  it('keeps a session fee off the tip and off the taxed job price', async () => {
    paymentRow = {
      paid_online_amount_cents: 0,
      tax_cents: 700,
      tax_rate_bps: 800,
    };

    const response = await complete({
      action: 'job_completed',
      sessionFees: [{ label: 'Pet hair', amountCents: 500 }],
      sessionPayment: { method: 'cash', amountCents: 10955 },
      tipCents: 1000,
    });

    expect(response.status).toBe(200);
    const call = vi.mocked(persistJobCompletedTransaction).mock.calls[0]?.[0];
    expect(call?.body.sessionFees).toEqual([
      { kind: 'fee', label: 'Pet hair', amountCents: 500 },
    ]);
    expect(call?.tipCents).toBe(1000);
    expect(call?.body.sessionPayment?.amountCents).toBe(10955);
    expect(call?.amountDue.sessionFeeCents).toBe(500);
    expect(call?.amountDue.taxCents).toBe(700);
    expect(call?.amountDue.adjustedTotalCents).toBe(9955);
    expect(call?.amountDue.sessionPayCents).toBe(9955);
    expect(call?.amountDue.amountDueCents).toBe(0);
  });

  it('accepts a tip on top of a balance already paid online', async () => {
    paymentRow = {
      paid_online_amount_cents: 8755,
      tax_cents: 0,
      tax_rate_bps: 0,
    };

    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 1000 },
      tipCents: 1000,
    });

    expect(response.status).toBe(200);
    expect(persistJobCompletedTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        tipCents: 1000,
        body: expect.objectContaining({
          sessionPayment: { method: 'cash', amountCents: 1000 },
        }),
        amountDue: expect.objectContaining({
          adjustedTotalCents: 8755,
          paidOnlineCents: 8755,
          sessionPayCents: 0,
          amountDueCents: 0,
        }),
      })
    );
  });

  it('completes with no tip and stores tip cents as 0', async () => {
    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 8755 },
    });

    expect(response.status).toBe(200);
    expect(persistJobCompletedTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        tipCents: 0,
        body: expect.objectContaining({
          sessionPayment: { method: 'cash', amountCents: 8755 },
        }),
        amountDue: expect.objectContaining({
          adjustedTotalCents: 8755,
          sessionPayCents: 8755,
          amountDueCents: 0,
        }),
      })
    );
    const call = vi.mocked(persistJobCompletedTransaction).mock.calls[0]?.[0];
    expect(call?.body.tipCents).toBeUndefined();
  });

  it('rejects when the pre-tip balance is still unpaid', async () => {
    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 9000 },
      tipCents: 1000,
    });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.stillDue,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('does not let the whole payment be called a tip', async () => {
    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 8755 },
      tipCents: 8755,
    });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.stillDue,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('rejects a tip larger than the amount collected', async () => {
    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 9755 },
      tipCents: 9756,
    });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.tipLargerThanCollected,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('rejects a tip sent without a session payment', async () => {
    const response = await complete({
      action: 'job_completed',
      tipCents: 1000,
    });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.tipNeedsPayment,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('rejects a card charge id on a cash payment before anything is written', async () => {
    const response = await complete({
      action: 'job_completed',
      sessionPayment: {
        method: 'cash',
        amountCents: 9755,
        stripePaymentIntentId: 'pi_cash',
      },
      tipCents: 1000,
    });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.offlineCardCharge,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('does not write the tip again when a completed visit is retried', async () => {
    bookingRow = confirmedBooking({
      status: 'completed',
      job_status: 'completed',
      work_handoff_status: 'skipped',
    });

    const response = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 9755 },
      tipCents: 1000,
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.sms.reason).toBe('duplicate');
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('keeps Tap to Pay on the verified tip when the body also sends one', async () => {
    vi.mocked(resolveTapToPayBookingContext).mockResolvedValue({
      ok: true,
      ctx: {
        bookingId: 'booking-1',
        businessId: 'biz-1',
        workHandoffStatus: 'skipped',
        servicePriceCents: 8755,
        addonDetails: [],
        paidOnlineAmountCents: 0,
        taxCents: 0,
        taxRateBps: 0,
        currency: 'usd',
        stripeAccountId: 'acct_123',
        discount: {},
      },
    });
    vi.mocked(verifyTapToPayPaymentIntent).mockResolvedValue({
      ok: true,
      paymentIntentId: 'pi_tap',
      amountCents: 9755,
      tipCents: 1000,
    });

    const response = await complete({
      action: 'job_completed',
      tipCents: 500,
      sessionPayment: {
        method: 'tap_to_pay',
        amountCents: 9755,
        stripePaymentIntentId: 'pi_tap',
      },
    });

    expect(response.status).toBe(200);
    expect(verifyTapToPayPaymentIntent).toHaveBeenCalledTimes(1);
    expect(persistJobCompletedTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        tipCents: 1000,
        body: expect.objectContaining({
          sessionPayment: {
            method: 'tap_to_pay',
            amountCents: 9755,
            stripePaymentIntentId: 'pi_tap',
          },
        }),
        amountDue: expect.objectContaining({
          adjustedTotalCents: 8755,
          sessionPayCents: 8755,
          amountDueCents: 0,
        }),
      })
    );
  });

  it('rejects Tap to Pay when the card charge is missing or did not succeed', async () => {
    const missing = await complete({
      action: 'job_completed',
      sessionPayment: { method: 'tap_to_pay', amountCents: 9755 },
      tipCents: 1000,
    });
    expect(await missing.json()).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch,
    });
    expect(verifyTapToPayPaymentIntent).not.toHaveBeenCalled();

    vi.mocked(resolveTapToPayBookingContext).mockResolvedValue({
      ok: true,
      ctx: {
        bookingId: 'booking-1',
        businessId: 'biz-1',
        workHandoffStatus: 'skipped',
        servicePriceCents: 8755,
        addonDetails: [],
        paidOnlineAmountCents: 0,
        taxCents: 0,
        taxRateBps: 0,
        currency: 'usd',
        stripeAccountId: 'acct_123',
        discount: {},
      },
    });
    vi.mocked(verifyTapToPayPaymentIntent).mockResolvedValue({
      ok: false,
      httpStatus: 400,
      error: 'Payment has not completed yet.',
    });

    const pending = await complete({
      action: 'job_completed',
      sessionPayment: {
        method: 'tap_to_pay',
        amountCents: 9755,
        stripePaymentIntentId: 'pi_tap',
      },
      tipCents: 1000,
    });
    expect(pending.status).toBe(400);
    expect(await pending.json()).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('rejects Tap to Pay when the card amount is not the amount collected', async () => {
    vi.mocked(resolveTapToPayBookingContext).mockResolvedValue({
      ok: true,
      ctx: {
        bookingId: 'booking-1',
        businessId: 'biz-1',
        workHandoffStatus: 'skipped',
        servicePriceCents: 8755,
        addonDetails: [],
        paidOnlineAmountCents: 0,
        taxCents: 0,
        taxRateBps: 0,
        currency: 'usd',
        stripeAccountId: 'acct_123',
        discount: {},
      },
    });
    vi.mocked(verifyTapToPayPaymentIntent).mockResolvedValue({
      ok: true,
      paymentIntentId: 'pi_tap',
      amountCents: 8000,
      tipCents: 0,
    });

    const response = await complete({
      action: 'job_completed',
      sessionPayment: {
        method: 'tap_to_pay',
        amountCents: 9755,
        stripePaymentIntentId: 'pi_tap',
      },
      tipCents: 1000,
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch,
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });

  it('keeps a Tap to Pay booking mismatch on its own sentence', async () => {
    vi.mocked(resolveTapToPayBookingContext).mockResolvedValue({
      ok: true,
      ctx: {
        bookingId: 'booking-1',
        businessId: 'biz-1',
        workHandoffStatus: 'skipped',
        servicePriceCents: 8755,
        addonDetails: [],
        paidOnlineAmountCents: 0,
        taxCents: 0,
        taxRateBps: 0,
        currency: 'usd',
        stripeAccountId: 'acct_123',
        discount: {},
      },
    });
    vi.mocked(verifyTapToPayPaymentIntent).mockResolvedValue({
      ok: false,
      httpStatus: 400,
      error: 'Payment is not for this booking.',
    });

    const response = await complete({
      action: 'job_completed',
      sessionPayment: {
        method: 'tap_to_pay',
        amountCents: 9755,
        stripePaymentIntentId: 'pi_tap',
      },
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      success: false,
      error: 'Payment is not for this booking.',
    });
    expect(persistJobCompletedTransaction).not.toHaveBeenCalled();
  });
});
