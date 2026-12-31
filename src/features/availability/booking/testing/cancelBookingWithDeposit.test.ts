import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelBookingWithDeposit } from '../server/cancelBookingWithDeposit';
import { updateBookingStatus } from '@/features/availability/services/bookingService';
import {
  expireBookingCheckoutSession,
  refundBookingOnlinePayment,
} from '../server/refundBookingOnlinePayment';

vi.mock('@/features/availability/services/bookingService', () => ({
  updateBookingStatus: vi.fn(async () => ({
    id: 'book_1',
    status: 'cancelled',
  })),
}));

vi.mock('../server/refundBookingOnlinePayment', () => ({
  refundBookingOnlinePayment: vi.fn(),
  expireBookingCheckoutSession: vi.fn(async () => undefined),
}));

function makeAdmin(opts: {
  booking?: Record<string, unknown> | null;
  payment?: Record<string, unknown> | null;
}) {
  const updates: Record<string, unknown>[] = [];
  const from = vi.fn((table: string) => ({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: table === 'bookings' ? (opts.booking ?? null) : null,
            error: null,
          }),
        }),
        maybeSingle: vi.fn().mockResolvedValue({
          data: table === 'booking_payments' ? (opts.payment ?? null) : null,
          error: null,
        }),
      }),
    }),
    update: vi.fn((payload: Record<string, unknown>) => {
      updates.push(payload);
      return {
        eq: vi.fn().mockResolvedValue({ error: null }),
      };
    }),
  }));
  return { admin: { from } as never, updates };
}

beforeEach(() => {
  vi.mocked(updateBookingStatus).mockClear();
  vi.mocked(refundBookingOnlinePayment).mockReset();
  vi.mocked(expireBookingCheckoutSession).mockClear();
});

describe('cancelBookingWithDeposit', () => {
  it('requires a refund or keep choice after an online payment', async () => {
    const { admin } = makeAdmin({
      booking: { id: 'book_1', status: 'confirmed', business_id: 'biz_1' },
      payment: { paid_online_amount_cents: 5000 },
    });

    const result = await cancelBookingWithDeposit(admin, {
      businessId: 'biz_1',
      bookingId: 'book_1',
    });

    expect(result).toEqual({
      ok: false,
      httpStatus: 409,
      error: 'Choose whether to refund or keep the deposit.',
    });
    expect(updateBookingStatus).not.toHaveBeenCalled();
  });

  it('keeps the deposit and then cancels', async () => {
    const { admin, updates } = makeAdmin({
      booking: { id: 'book_1', status: 'confirmed', business_id: 'biz_1' },
      payment: { paid_online_amount_cents: 5000 },
    });

    const result = await cancelBookingWithDeposit(admin, {
      businessId: 'biz_1',
      bookingId: 'book_1',
      depositResolution: 'keep',
    });

    expect(result.ok).toBe(true);
    expect(updates[0]).toMatchObject({ deposit_resolution: 'kept' });
    expect(refundBookingOnlinePayment).not.toHaveBeenCalled();
    expect(updateBookingStatus).toHaveBeenCalledOnce();
  });

  it('does not cancel when the refund fails', async () => {
    vi.mocked(refundBookingOnlinePayment).mockResolvedValue({
      ok: false,
      error: 'Could not refund the deposit. The appointment was not cancelled.',
    });
    const { admin } = makeAdmin({
      booking: { id: 'book_1', status: 'confirmed', business_id: 'biz_1' },
      payment: {
        paid_online_amount_cents: 5000,
        last_checkout_session_id: 'cs_1',
      },
    });

    const result = await cancelBookingWithDeposit(admin, {
      businessId: 'biz_1',
      bookingId: 'book_1',
      depositResolution: 'refund',
    });

    expect(result.ok).toBe(false);
    expect(updateBookingStatus).not.toHaveBeenCalled();
  });

  it('expires an unpaid checkout session before cancel', async () => {
    const { admin } = makeAdmin({
      booking: { id: 'book_1', status: 'confirmed', business_id: 'biz_1' },
      payment: {
        paid_online_amount_cents: 0,
        last_checkout_session_id: 'cs_open',
      },
    });

    const result = await cancelBookingWithDeposit(admin, {
      businessId: 'biz_1',
      bookingId: 'book_1',
    });

    expect(result.ok).toBe(true);
    expect(expireBookingCheckoutSession).toHaveBeenCalledWith(admin, {
      businessId: 'biz_1',
      checkoutSessionId: 'cs_open',
    });
    expect(updateBookingStatus).toHaveBeenCalledOnce();
  });
});
