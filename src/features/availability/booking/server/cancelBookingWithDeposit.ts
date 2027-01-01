import { updateBookingStatus } from '@/features/availability/services/bookingService';
import type { BookingRow } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import type { SupabaseClient } from '@supabase/supabase-js';
import { selectWithOptionalRefundColumns } from './bookingPaymentRefundColumns';
import {
  expireBookingCheckoutSession,
  refundBookingOnlinePayment,
} from './refundBookingOnlinePayment';

export type BookingDepositCancelResolution = 'refund' | 'keep';

export type CancelBookingWithDepositResult =
  | { ok: true; row: BookingRow }
  | { ok: false; httpStatus: number; error: string };

type PaymentCancelRow = {
  paid_online_amount_cents: number | null;
  last_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  deposit_resolution: string | null;
};

function paidOnlineCents(row: PaymentCancelRow | null): number {
  return Math.max(0, Number(row?.paid_online_amount_cents) || 0);
}

/**
 * Cancels a confirmed visit. A collected online payment needs refund or keep.
 * Refund runs first; a failed refund leaves the appointment in place.
 */
export async function cancelBookingWithDeposit(
  admin: SupabaseClient,
  args: {
    businessId: string;
    bookingId: string;
    depositResolution?: BookingDepositCancelResolution | null;
  }
): Promise<CancelBookingWithDepositResult> {
  const bookingId = args.bookingId.trim();
  const businessId = args.businessId.trim();
  if (!bookingId || !businessId) {
    return { ok: false, httpStatus: 400, error: 'Booking ID required' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const { data: booking, error: bookingError } = await db
    .from('bookings')
    .select('id, status, business_id')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (bookingError || !booking) {
    return { ok: false, httpStatus: 404, error: 'Booking not found' };
  }

  if (booking.status === 'cancelled') {
    const row = await updateBookingStatus(
      admin,
      bookingId,
      'cancelled',
      businessId
    );
    if (!row) {
      return { ok: false, httpStatus: 404, error: 'Booking not found' };
    }
    return { ok: true, row };
  }

  const { data: payment, error: paymentError } =
    await selectWithOptionalRefundColumns({
      columns: 'paid_online_amount_cents, last_checkout_session_id',
      refundColumns: 'stripe_payment_intent_id, deposit_resolution',
      select: columns =>
        db
          .from('booking_payments')
          .select(columns)
          .eq('booking_id', bookingId)
          .maybeSingle(),
    });

  if (paymentError) {
    console.error('[booking-cancel] load payment failed', paymentError);
    return {
      ok: false,
      httpStatus: 500,
      error: 'Could not load payment for this appointment.',
    };
  }

  const paymentRow = (payment ?? null) as PaymentCancelRow | null;
  const paidCents = paidOnlineCents(paymentRow);
  const resolution = args.depositResolution ?? null;

  if (paidCents > 0 && paymentRow?.deposit_resolution !== 'refunded') {
    if (resolution !== 'refund' && resolution !== 'keep') {
      return {
        ok: false,
        httpStatus: 409,
        error: 'Choose whether to refund or keep the deposit.',
      };
    }

    if (resolution === 'refund') {
      const refunded = await refundBookingOnlinePayment(admin, {
        bookingId,
        businessId,
        amountCents: paidCents,
        storedPaymentIntentId: paymentRow?.stripe_payment_intent_id,
        checkoutSessionId: paymentRow?.last_checkout_session_id,
      });
      if (!refunded.ok) {
        return { ok: false, httpStatus: 502, error: refunded.error };
      }

      const { error: refundUpdateError } = await db
        .from('booking_payments')
        .update({
          deposit_resolution: 'refunded',
          refunded_amount_cents: refunded.amountCents,
          stripe_refund_id: refunded.refundId,
          refund_status: refunded.status,
          stripe_payment_intent_id: refunded.paymentIntentId,
          deposit_resolved_at: new Date().toISOString(),
        })
        .eq('booking_id', bookingId);

      if (refundUpdateError) {
        console.error(
          '[booking-cancel] store refund failed',
          refundUpdateError
        );
        return {
          ok: false,
          httpStatus: 500,
          error:
            'The refund started, but the appointment could not be updated. Try again.',
        };
      }
    } else {
      const { error: keepUpdateError } = await db
        .from('booking_payments')
        .update({
          deposit_resolution: 'kept',
          refunded_amount_cents: 0,
          refund_status: null,
          stripe_refund_id: null,
          deposit_resolved_at: new Date().toISOString(),
        })
        .eq('booking_id', bookingId);

      if (keepUpdateError) {
        console.error('[booking-cancel] store keep failed', keepUpdateError);
        return {
          ok: false,
          httpStatus: 500,
          error: 'Could not record the kept deposit.',
        };
      }
    }
  } else if (paidCents <= 0) {
    await expireBookingCheckoutSession(admin, {
      businessId,
      checkoutSessionId: paymentRow?.last_checkout_session_id,
    });
  }

  const row = await updateBookingStatus(
    admin,
    bookingId,
    'cancelled',
    businessId
  );
  if (!row) {
    return { ok: false, httpStatus: 404, error: 'Booking not found' };
  }
  return { ok: true, row };
}
