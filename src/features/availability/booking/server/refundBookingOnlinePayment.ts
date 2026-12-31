import { getStripePlatform } from '@/libs/stripe/platformClient';
import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import { loadBookingStripeAccountId } from './loadBookingStripeAccountId';
import { stripeObjectId } from './stripeObjectId';

export type BookingRefundStatus = 'pending' | 'succeeded' | 'failed';

export type RefundBookingOnlinePaymentResult =
  | {
      ok: true;
      refundId: string;
      amountCents: number;
      status: BookingRefundStatus;
      paymentIntentId: string;
    }
  | { ok: false; error: string };

function mapRefundStatus(
  status: Stripe.Refund['status'] | null | undefined
): BookingRefundStatus {
  if (status === 'succeeded') return 'succeeded';
  if (status === 'failed' || status === 'canceled') return 'failed';
  return 'pending';
}

async function resolvePaymentIntentId(
  admin: SupabaseClient,
  args: {
    bookingId: string;
    stripeAccountId: string;
    storedPaymentIntentId: string | null;
    checkoutSessionId: string | null;
  }
): Promise<string> {
  if (args.storedPaymentIntentId) return args.storedPaymentIntentId;

  const stripe = getStripePlatform();
  if (args.checkoutSessionId) {
    const session = await stripe.checkout.sessions.retrieve(
      args.checkoutSessionId,
      { stripeAccount: args.stripeAccountId }
    );
    const fromSession = stripeObjectId(session.payment_intent);
    if (fromSession) return fromSession;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any)
    .from('booking_checkout_sessions')
    .select('stripe_payment_intent_id')
    .eq('booking_id', args.bookingId)
    .not('stripe_payment_intent_id', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return typeof data?.stripe_payment_intent_id === 'string'
    ? data.stripe_payment_intent_id.trim()
    : '';
}

/**
 * Refunds the online amount collected for a booking on the shop Connect account.
 * Reuses an existing succeeded/pending refund when Stripe already returned the money.
 */
export async function refundBookingOnlinePayment(
  admin: SupabaseClient,
  args: {
    bookingId: string;
    businessId: string;
    amountCents: number;
    storedPaymentIntentId?: string | null;
    checkoutSessionId?: string | null;
  }
): Promise<RefundBookingOnlinePaymentResult> {
  const amountCents = Math.max(0, Math.round(args.amountCents));
  if (amountCents <= 0) {
    return { ok: false, error: 'There is no online payment to refund.' };
  }

  const stripeAccountId = await loadBookingStripeAccountId(
    admin,
    args.businessId
  );
  if (!stripeAccountId) {
    return {
      ok: false,
      error: 'Stripe is not connected for this shop.',
    };
  }

  try {
    const paymentIntentId = await resolvePaymentIntentId(admin, {
      bookingId: args.bookingId,
      stripeAccountId,
      storedPaymentIntentId: args.storedPaymentIntentId?.trim() || null,
      checkoutSessionId: args.checkoutSessionId?.trim() || null,
    });
    if (!paymentIntentId) {
      return {
        ok: false,
        error: 'Could not find the original card payment to refund.',
      };
    }

    const stripe = getStripePlatform();
    const paymentIntent = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ['latest_charge'] },
      { stripeAccount: stripeAccountId }
    );
    const charge =
      paymentIntent.latest_charge &&
      typeof paymentIntent.latest_charge === 'object'
        ? paymentIntent.latest_charge
        : null;
    const alreadyRefunded = Math.max(0, charge?.amount_refunded ?? 0);
    const received = Math.max(
      0,
      charge?.amount ?? paymentIntent.amount_received ?? 0
    );
    const remainingRefundable = Math.max(0, received - alreadyRefunded);

    if (remainingRefundable <= 0) {
      const existing = await stripe.refunds.list(
        { payment_intent: paymentIntentId, limit: 1 },
        { stripeAccount: stripeAccountId }
      );
      const refund = existing.data[0];
      if (!refund) {
        return { ok: false, error: 'This payment was already refunded.' };
      }
      return {
        ok: true,
        refundId: refund.id,
        amountCents: Math.max(amountCents, refund.amount),
        status: mapRefundStatus(refund.status),
        paymentIntentId,
      };
    }

    const refundAmount = Math.min(amountCents, remainingRefundable);
    const refund = await stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount: refundAmount,
        reason: 'requested_by_customer',
        metadata: {
          kind: 'booking_online_refund',
          bookingId: args.bookingId,
          businessId: args.businessId,
        },
      },
      {
        stripeAccount: stripeAccountId,
        idempotencyKey: `booking-online-refund:${args.bookingId}`,
      }
    );

    const status = mapRefundStatus(refund.status);
    if (status === 'failed') {
      return {
        ok: false,
        error: 'Stripe could not refund this payment.',
      };
    }

    return {
      ok: true,
      refundId: refund.id,
      amountCents: refund.amount,
      status,
      paymentIntentId,
    };
  } catch (error) {
    console.error('[booking-cancel] refund failed', {
      bookingId: args.bookingId,
      error,
    });
    return {
      ok: false,
      error: 'Could not refund the deposit. The appointment was not cancelled.',
    };
  }
}

export async function expireBookingCheckoutSession(
  admin: SupabaseClient,
  args: {
    businessId: string;
    checkoutSessionId: string | null | undefined;
  }
): Promise<void> {
  const sessionId = args.checkoutSessionId?.trim() || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return;

  const stripeAccountId = await loadBookingStripeAccountId(
    admin,
    args.businessId
  );
  if (!stripeAccountId) return;

  try {
    await getStripePlatform().checkout.sessions.expire(sessionId, {
      stripeAccount: stripeAccountId,
    });
  } catch (error) {
    console.warn('[booking-cancel] expire checkout skipped', {
      sessionId,
      error,
    });
  }
}
