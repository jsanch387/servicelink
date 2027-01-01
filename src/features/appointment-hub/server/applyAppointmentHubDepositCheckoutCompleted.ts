import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import { refundBookingOnlinePayment } from '@/features/availability/booking/server/refundBookingOnlinePayment';
import { stripeObjectId } from '@/features/availability/booking/server/stripeObjectId';
import { appointmentHubDepositDueCents } from '../utils/appointmentHubDepositDueCents';
import { APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND } from './appointmentHubDepositCheckoutKind';
import { notifyAppointmentHubDepositPaid } from './notifyAppointmentHubDepositPaid';
import { notifyOwnerAppointmentDepositPaid } from './notifyOwnerAppointmentDepositPaid';

export function isAppointmentHubDepositCheckoutKind(
  metadata: Stripe.Metadata | null | undefined
): boolean {
  return metadata?.kind === APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND;
}

export type ApplyAppointmentHubDepositCheckoutResult =
  | { handled: true }
  | { handled: false; reason: string };

/**
 * Marks an existing owner-created visit deposit paid after Checkout succeeds.
 * Does not create a booking. The amount must match the deposit still due.
 */
export async function applyAppointmentHubDepositCheckoutCompleted(
  supabase: SupabaseClient,
  args: {
    session: Stripe.Checkout.Session;
    eventId?: string;
  }
): Promise<ApplyAppointmentHubDepositCheckoutResult> {
  const { session, eventId } = args;
  if (!isAppointmentHubDepositCheckoutKind(session.metadata)) {
    return { handled: false, reason: 'not_appointment_hub_deposit' };
  }
  if (session.payment_status !== 'paid') {
    return { handled: true };
  }

  const bookingId =
    typeof session.metadata?.bookingId === 'string'
      ? session.metadata.bookingId.trim()
      : '';
  if (!bookingId) {
    console.error('[appointment-hub:checkout] missing booking id', {
      eventId,
      sessionId: session.id,
    });
    return { handled: true };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const [{ data: payment, error }, { data: booking }] = await Promise.all([
    db
      .from('booking_payments')
      .select(
        'booking_id, business_id, payment_status, total_amount_cents, remaining_amount_cents, required_online_amount_cents, paid_online_amount_cents'
      )
      .eq('booking_id', bookingId)
      .maybeSingle(),
    db.from('bookings').select('status').eq('id', bookingId).maybeSingle(),
  ]);

  if (error || !payment) {
    console.error('[appointment-hub:checkout] load payment failed', {
      eventId,
      sessionId: session.id,
      bookingId,
      error,
    });
    return { handled: true };
  }

  const businessId = String(payment.business_id ?? '');
  const paymentIntentId = stripeObjectId(session.payment_intent);
  const amountPaidCents =
    typeof session.amount_total === 'number' ? session.amount_total : 0;

  if (booking?.status === 'cancelled') {
    if (amountPaidCents > 0 && businessId) {
      await refundBookingOnlinePayment(supabase, {
        bookingId,
        businessId,
        amountCents: amountPaidCents,
        storedPaymentIntentId: paymentIntentId,
        checkoutSessionId: session.id,
      });
    }
    return { handled: true };
  }

  const paidCents = Math.max(0, Number(payment.paid_online_amount_cents) || 0);
  const remainingCents = Math.max(
    0,
    Number(payment.remaining_amount_cents) || 0
  );
  const requiredOnlineAmountCents = Math.max(
    0,
    Number(payment.required_online_amount_cents) || 0
  );
  const totalCents = Math.max(0, Number(payment.total_amount_cents) || 0);
  const depositDueCents = appointmentHubDepositDueCents({
    remainingCents,
    paidCents,
    depositCents: requiredOnlineAmountCents,
  });

  if (depositDueCents <= 0) return { handled: true };

  if (amountPaidCents !== depositDueCents) {
    console.error('[appointment-hub:checkout] amount mismatch', {
      eventId,
      sessionId: session.id,
      bookingId,
      depositDueCents,
      amountPaidCents,
    });
    return { handled: true };
  }

  const nextPaidCents = paidCents + amountPaidCents;
  const nextRemainingCents = Math.max(0, totalCents - nextPaidCents);
  const paymentStatus = nextRemainingCents > 0 ? 'deposit_paid' : 'paid_full';

  const { data: updatedRows, error: updateError } = await db
    .from('booking_payments')
    .update({
      provider: 'stripe',
      payment_status: paymentStatus,
      payment_method_selected: 'pay_now',
      paid_online_amount_cents: nextPaidCents,
      remaining_amount_cents: nextRemainingCents,
      last_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId || null,
      paid_at: new Date().toISOString(),
    })
    .eq('booking_id', bookingId)
    .eq('payment_status', payment.payment_status)
    .select('booking_id');

  if (updateError) {
    console.error('[appointment-hub:checkout] mark deposit paid failed', {
      eventId,
      sessionId: session.id,
      bookingId,
      error: updateError,
    });
    return { handled: true };
  }

  if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
    return { handled: true };
  }

  await Promise.all([
    notifyAppointmentHubDepositPaid(supabase, {
      bookingId,
      businessId,
      depositCents: amountPaidCents,
      remainingCents: nextRemainingCents,
      totalCents,
      hubCode:
        typeof session.metadata?.hubCode === 'string'
          ? session.metadata.hubCode.trim()
          : '',
    }),
    notifyOwnerAppointmentDepositPaid(supabase, {
      businessId,
      bookingId,
      depositCents: amountPaidCents,
    }),
  ]);

  return { handled: true };
}
