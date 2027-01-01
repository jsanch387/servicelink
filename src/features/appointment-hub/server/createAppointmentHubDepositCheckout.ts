import { getPublicAppointmentHubPath } from '@/constants/routes';
import { getAppBaseUrl } from '@/libs/stripe/appBaseUrl';
import { getStripePlatform } from '@/libs/stripe/platformClient';
import { userFacingStripeConnectCheckoutError } from '@/libs/stripe/userFacingStripeConnectCheckoutError';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  APPOINTMENT_HUB_DEPOSIT_CARD_MIN_CENTS,
  APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND,
} from './appointmentHubDepositCheckoutKind';
import { applyAppointmentHubDepositCheckoutCompleted } from './applyAppointmentHubDepositCheckoutCompleted';
import { loadAppointmentHubDepositCheckoutTarget } from './loadAppointmentHubDepositCheckoutTarget';

export type CreateAppointmentHubDepositCheckoutResult =
  | { ok: true; url: string }
  | { ok: true; alreadyPaid: true }
  | { ok: false; httpStatus: number; error: string };

export async function createAppointmentHubDepositCheckout(
  admin: SupabaseClient,
  request: Request,
  hubCode: string
): Promise<CreateAppointmentHubDepositCheckoutResult> {
  const target = await loadAppointmentHubDepositCheckoutTarget(admin, hubCode);
  if (!target) {
    return { ok: false, httpStatus: 404, error: 'Appointment not found.' };
  }
  if (
    target.bookingStatus === 'cancelled' ||
    target.bookingStatus === 'expired'
  ) {
    return {
      ok: false,
      httpStatus: 409,
      error: 'This appointment cannot take a deposit.',
    };
  }
  if (target.depositDueCents <= 0) {
    return { ok: true, alreadyPaid: true };
  }
  if (target.depositDueCents < APPOINTMENT_HUB_DEPOSIT_CARD_MIN_CENTS) {
    return {
      ok: false,
      httpStatus: 422,
      error: 'This amount is too small to pay by card.',
    };
  }

  const baseUrl = getAppBaseUrl(request);
  const hubUrl = `${baseUrl}${getPublicAppointmentHubPath(target.hubCode)}`;
  const stripe = getStripePlatform();

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        customer_email: target.customerEmail ?? undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: target.depositDueCents,
              product_data: {
                name: 'Appointment deposit',
                description: `Deposit for ${target.businessName}`,
              },
            },
          },
        ],
        success_url: `${hubUrl}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: hubUrl,
        payment_intent_data: {
          description: `Deposit for ${target.businessName}`,
          metadata: {
            kind: APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND,
            bookingId: target.bookingId,
            businessId: target.businessId,
            hubCode: target.hubCode,
          },
        },
        metadata: {
          kind: APPOINTMENT_HUB_DEPOSIT_CHECKOUT_KIND,
          bookingId: target.bookingId,
          businessId: target.businessId,
          hubCode: target.hubCode,
        },
      },
      { stripeAccount: target.stripeAccountId }
    );

    if (!session.url) {
      return {
        ok: false,
        httpStatus: 502,
        error: 'Stripe did not return a checkout URL.',
      };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as any)
      .from('booking_payments')
      .update({ last_checkout_session_id: session.id })
      .eq('booking_id', target.bookingId);

    return { ok: true, url: session.url };
  } catch (error) {
    console.error(
      '[appointment-hub:checkout] checkout.sessions.create failed',
      error
    );
    return {
      ok: false,
      httpStatus: 500,
      error: userFacingStripeConnectCheckoutError(error),
    };
  }
}

/**
 * When the customer returns from Checkout, mark the deposit paid if Stripe
 * already collected the money. The webhook does the same update.
 */
export async function confirmAppointmentHubDepositCheckoutReturn(
  admin: SupabaseClient,
  hubCode: string,
  sessionId: string
): Promise<void> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || sessionId.length > 255) return;

  const target = await loadAppointmentHubDepositCheckoutTarget(admin, hubCode);
  if (!target || target.depositDueCents <= 0) return;

  try {
    const session = await getStripePlatform().checkout.sessions.retrieve(
      sessionId,
      { stripeAccount: target.stripeAccountId }
    );
    if (session.metadata?.bookingId !== target.bookingId) return;
    if (session.payment_status !== 'paid') return;
    await applyAppointmentHubDepositCheckoutCompleted(admin, {
      session,
      eventId: 'checkout_return',
    });
  } catch (error) {
    console.error('[appointment-hub:checkout] confirm return failed', error);
  }
}
