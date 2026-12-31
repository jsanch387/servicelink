import { getStripePlatform } from '@/libs/stripe/platformClient';
import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import { stripeObjectId } from './stripeObjectId';

type RefundStatus = 'pending' | 'succeeded' | 'failed';

function mapRefundStatus(
  status: Stripe.Refund['status'] | null | undefined
): RefundStatus {
  if (status === 'succeeded') return 'succeeded';
  if (status === 'failed' || status === 'canceled') return 'failed';
  return 'pending';
}

async function findPaymentByIntentOrRefund(
  admin: SupabaseClient,
  args: { paymentIntentId: string; refundId: string; bookingId: string }
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  if (args.refundId) {
    const { data } = await db
      .from('booking_payments')
      .select(
        'booking_id, paid_online_amount_cents, deposit_resolution, stripe_refund_id'
      )
      .eq('stripe_refund_id', args.refundId)
      .maybeSingle();
    if (data) return data;
  }
  if (args.paymentIntentId) {
    const { data } = await db
      .from('booking_payments')
      .select(
        'booking_id, paid_online_amount_cents, deposit_resolution, stripe_refund_id'
      )
      .eq('stripe_payment_intent_id', args.paymentIntentId)
      .maybeSingle();
    if (data) return data;
  }
  if (args.bookingId) {
    const { data } = await db
      .from('booking_payments')
      .select(
        'booking_id, paid_online_amount_cents, deposit_resolution, stripe_refund_id'
      )
      .eq('booking_id', args.bookingId)
      .maybeSingle();
    if (data) return data;
  }
  return null;
}

async function bookingIdFromPaymentIntent(
  paymentIntentId: string,
  stripeAccountId: string
): Promise<string> {
  if (!paymentIntentId || !stripeAccountId) return '';
  try {
    const intent = await getStripePlatform().paymentIntents.retrieve(
      paymentIntentId,
      { stripeAccount: stripeAccountId }
    );
    return typeof intent.metadata?.bookingId === 'string'
      ? intent.metadata.bookingId.trim()
      : '';
  } catch (error) {
    console.error('[booking-refund] payment intent lookup failed', {
      paymentIntentId,
      error,
    });
    return '';
  }
}

/**
 * Keeps booking_payments in sync when Stripe refunds a deposit, including
 * refunds started from the Dashboard.
 */
export async function applyBookingDepositRefundWebhook(
  admin: SupabaseClient,
  args: {
    eventId?: string;
    stripeAccountId: string;
    refund?: Stripe.Refund | null;
    charge?: Stripe.Charge | null;
  }
): Promise<void> {
  const refund = args.refund ?? null;
  const charge = args.charge ?? null;
  const paymentIntentId =
    stripeObjectId(refund?.payment_intent) ||
    stripeObjectId(charge?.payment_intent);
  const refundId = refund?.id?.trim() || '';
  let bookingId =
    typeof refund?.metadata?.bookingId === 'string'
      ? refund.metadata.bookingId.trim()
      : '';

  if (!bookingId) {
    bookingId = await bookingIdFromPaymentIntent(
      paymentIntentId,
      args.stripeAccountId
    );
  }

  const payment = await findPaymentByIntentOrRefund(admin, {
    paymentIntentId,
    refundId,
    bookingId,
  });
  if (!payment) return;

  const paidCents = Math.max(0, Number(payment.paid_online_amount_cents) || 0);
  const refundedCents = Math.max(
    0,
    refund?.amount ?? charge?.amount_refunded ?? 0
  );
  if (paidCents > 0 && refundedCents <= 0 && !charge?.refunded) return;

  const status = refund
    ? mapRefundStatus(refund.status)
    : charge?.refunded
      ? 'succeeded'
      : 'pending';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from('booking_payments')
    .update({
      deposit_resolution: 'refunded',
      refunded_amount_cents: refundedCents || paidCents,
      stripe_refund_id: refundId || payment.stripe_refund_id || null,
      refund_status: status,
      stripe_payment_intent_id: paymentIntentId || null,
      deposit_resolved_at: new Date().toISOString(),
    })
    .eq('booking_id', payment.booking_id);

  if (error) {
    console.error('[booking-refund] webhook update failed', {
      eventId: args.eventId,
      bookingId: payment.booking_id,
      error,
    });
    throw error;
  }
}
