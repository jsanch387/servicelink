/**
 * POST /api/stripe/webhook
 *
 * Stripe webhook endpoint. Verifies signature, ensures idempotency, then
 * updates the database (e.g. set user to Pro after checkout.session.completed).
 *
 * Env: STRIPE_WEBHOOK_SECRET (whsec_... from Stripe Dashboard → Webhooks).
 * Requires stripe_webhook_events table for idempotency (see README).
 *
 * ---
 * **Logging & privacy**
 *
 * `console.error` / `console.warn` here run **only on the server** (terminal, Vercel
 * logs, your log drain). They are **not** sent to visitors’ browsers. The **Stripe
 * webhook is called by Stripe’s servers**, not by your customers, so it does not show
 * up in a normal user’s Network tab when they use your app.
 *
 * Prefer logging **Stripe `event.id` (`evt_…`)** for support correlation. Avoid logging
 * secrets (signing keys, raw webhook body, payment method details). Keep **HTTP
 * responses** generic (`{ error: '…' }`) so any 4xx/5xx body that Stripe (or a proxy)
 * might record does not leak internal DB messages.
 */

import { resolvePublicBookingFreeTierGate } from '@/features/availability/booking/server/publicBookingFreeTierCap';
import type {
  CreateBookingJobItem,
  CustomerFormData,
} from '@/features/availability/booking/types';
import type { BookingReferralSource } from '@/features/booking-attribution/constants';
import { parseBookingReferralSource } from '@/features/booking-attribution/utils/bookingReferralCookieValue';
import {
  clientServiceLocationChoice,
  resolvePersistedBookingServiceLocationType,
} from '@/features/availability/booking/utils/resolveBookingServiceLocationType';
import {
  appointmentServiceNameSummary,
  jobGrossCents,
  parseOwnerManualBookingJobs,
  sumJobDurationMinutes,
  sumJobGrossCents,
  toBookingJobDetails,
} from '@/features/availability/booking/utils/ownerManualBookingJobs';
import { appointmentMoneyFieldsFromJobs } from '@/features/availability/booking/utils/resolveBookingLineSubtotalCents';
import { PUBLIC_BOOKING_MAX_JOBS } from '@/features/availability/booking/constants/publicBookingJobs';
import { salesTaxEmailLine } from '@/features/availability/booking/utils/publicBookingSalesTax';
import { createBooking } from '@/features/availability/services/bookingService';
import { enforceFreeTierBookingCapBeforeCreate } from '@/features/availability/services/enforceFreeTierBookingCapBeforeCreate';
import { businessHasAnyBooking } from '@/features/onboarding-v3/server/businessHasTestBooking';
import { notifyOwnerForAvailabilityBookingCreated } from '@/features/availability/services/notifyOwnerForAvailabilityBookingCreated';
import {
  buildPublicBookingServiceLocation,
  resolveEffectiveCustomerServiceLocation,
} from '@/features/business-profile/utils/publicServiceLocation';
import {
  sendAvailabilityBookingCustomerConfirmationEmail,
  type AvailabilityBookingNotificationPayload,
} from '@/features/email';
import { resolveAppointmentHubUrl } from '@/features/appointment-hub/server/resolveAppointmentHubUrl';
import { buildBookingConfirmedSms, sendAndRecordSms } from '@/features/sms';
import { buildAvailabilityBookingEmailServiceLocation } from '@/features/email/availability-booking-notification/buildAvailabilityBookingEmailServiceLocation';
import { buildStripeCheckoutPaymentSummary } from '@/features/email/availability-booking-notification/buildAvailabilityBookingPaymentSummary';
import { ensureMaintenanceEnrollmentInitialBooking } from '@/features/maintenance/server/ensureMaintenanceEnrollmentInitialBooking';
import { hasMaintenanceAnchorScheduled } from '@/features/maintenance/server/hasMaintenanceAnchorScheduled';
import { MAINTENANCE_ENROLLMENT_PAYMENT_PAID_CARD } from '@/features/maintenance/server/maintenanceEnrollmentPaymentStatus';
import { sendMaintenanceEnrollmentConfirmedIfApplicable } from '@/features/maintenance/server/sendMaintenanceEnrollmentConfirmedIfApplicable';
import { resolveBookingDiscountSnapshot } from '@/features/marketing/server/resolveBookingDiscountSnapshot';
import { normalizeEnteredPromoCode } from '@/features/marketing/server/resolveBookingPromoDiscountSnapshot';
import { reconcileExtraPlatformProSubscriptions } from '@/features/pricing/server/openPlatformSubscriptions';
import { downgradeProfileFromSubscriptionEnd } from '@/features/pricing/server/downgradeProfileFromSubscriptionEnd';
import { notifyPaymentFailedOnce } from '@/features/pricing/server/notifyPaymentFailedOnce';
import { resolveBillingIntervalFromStripeSubscription } from '@/features/pricing/server/resolveSubscriptionBillingInterval';
import {
  platformPlanForStripeSubscription,
  stampCatalogPlatformPlanMetadata,
} from '@/libs/stripe/platformPlanForStripeSubscription';
import { scheduleProFirstPaidSideEffects } from '@/features/marketing-attribution/server/scheduleProFirstPaidSideEffects';
import { subscriptionCurrentPeriodEndUnix } from '@/features/pricing/server/stripeSubscriptionPeriodEnd';
import { syncProfileFromSubscriptionUpdated } from '@/features/pricing/server/syncProfileFromSubscriptionUpdated';
import { applyPlatformProCheckoutSessionCompleted } from '@/features/pricing/server/applyPlatformProCheckoutSessionCompleted';
import { subscriptionIsScheduledCancelWithoutRenewal } from '@/features/pricing/utils/subscriptionScheduledCancel';
import { applyAppointmentHubDepositCheckoutCompleted } from '@/features/appointment-hub/server/applyAppointmentHubDepositCheckoutCompleted';
import { applyBookingDepositRefundWebhook } from '@/features/availability/booking/server/applyBookingDepositRefundWebhook';
import { applyCustomerInvoiceCheckoutCompleted } from '@/features/invoices/server/applyCustomerInvoiceCheckoutCompleted';
import { applyWalkUpPaymentCheckoutCompleted } from '@/features/payments/walk-up/applyWalkUpPaymentCheckoutCompleted';
import { applyWalkUpPaymentCheckoutExpired } from '@/features/payments/walk-up/applyWalkUpPaymentCheckoutExpired';
import { recordBookingTapToPayStripeFeeFromWebhook } from '@/features/availability/booking/server/storeBookingTapToPayStripeFee';
import { applyWalkUpTapToPayPaymentIntent } from '@/features/payments/walk-up/applyWalkUpTapToPayPaymentIntent';
import { WALKUP_PAYMENT_TAP_TO_PAY_KIND } from '@/features/payments/walk-up/constants';
import { applyMembershipCheckoutSessionCompleted } from '@/features/subscriptions/server/applyMembershipCheckoutSessionCompleted';
import { applyMembershipInvoiceEvent } from '@/features/subscriptions/server/applyMembershipInvoiceEvent';
import { applyMembershipSubscriptionLifecycle } from '@/features/subscriptions/server/applyMembershipSubscriptionLifecycle';
import { stripeSubscriptionIdFromInvoice } from '@/features/subscriptions/server/membershipStripeHelpers';
import { getStripePlatform } from '@/libs/stripe';
import { applyQuoteCheckoutCompleted } from '@/features/quotes/server/quoteCheckout';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { headers } from 'next/headers';
import { NextRequest, NextResponse, after } from 'next/server';
import Stripe from 'stripe';

/** Stripe expects a 2xx within ~10s; booking DB writes must finish first, emails run after. */
export const maxDuration = 60;

function logBookingWebhook(message: string, payload?: Record<string, unknown>) {
  if (
    process.env.NODE_ENV !== 'development' &&
    process.env.NEXT_PUBLIC_DEBUG_BOOKING_CHECKOUT !== 'true'
  ) {
    return;
  }
  void payload;
  console.log('[booking-checkout:webhook]', message);
}

/**
 * Minimal server-side trace logs for Stripe booking checkout flow.
 * Logs only operational IDs/status (no customer PII, no payment method details).
 */
function logBookingCheckoutStage(
  stage: string,
  details?: {
    eventId?: string;
    sessionId?: string;
    checkoutSessionRowId?: string;
    bookingId?: string;
    paymentStatus?: string;
  }
) {
  console.info('[booking-checkout:stage]', stage, details ?? {});
}

/** Email collected on Stripe Checkout when the booking form left it blank. */
function stripeCheckoutCollectedEmail(
  session: Stripe.Checkout.Session
): string {
  const direct =
    typeof session.customer_email === 'string'
      ? session.customer_email.trim()
      : '';
  if (direct.length > 0) return direct;
  const fromDetails = session.customer_details?.email;
  return typeof fromDetails === 'string' ? fromDetails.trim() : '';
}

type StoredBookingCheckoutPayload = {
  businessId: string;
  businessSlug: string;
  serviceId?: string;
  serviceName: string;
  servicePriceOptionLabel?: string;
  servicePriceCents?: number;
  selectedAddOns?: Array<{
    id: string;
    name: string;
    priceCents: number;
    durationMinutes?: number | null;
  }>;
  durationMinutes: number;
  scheduledDate: string;
  startTime: string;
  customer: {
    fullName: string;
    email: string;
    phone?: string;
    streetAddress?: string;
    unitApt?: string;
    city?: string;
    state?: string;
    zip?: string;
    vehicleYear?: string;
    vehicleMake?: string;
    vehicleModel?: string;
    petName?: string;
    petSpecies?: string;
    petBreed?: string;
    petSize?: string;
    notes?: string;
  };
  totalPriceCents: number;
  requiredOnlineAmountCents: number;
  /** Frozen at checkout. Zero when the business was not collecting tax. */
  taxRateBps?: number;
  taxCents?: number;
  paymentMethodSelected: 'pay_now' | 'pay_in_person' | 'none';
  depositType?: 'fixed' | 'percent' | null;
  depositValue?: number | null;
  customerServiceLocation?: 'mobile' | 'shop';
  serviceLocationType?: 'mobile' | 'shop';
  promoCode?: string;
  referralSource?: BookingReferralSource | null;
  jobs?: CreateBookingJobItem[];
  /** Public SMS opt-in from contact checkbox (default true when omitted). */
  agreedToNotifications?: boolean;
  /** Set by checkout when a signed-in shop user started the payment. */
  createdByUserId?: string;
};

function customerFormFromCheckoutStored(
  c: StoredBookingCheckoutPayload['customer']
): CustomerFormData {
  return {
    fullName: c.fullName,
    email: c.email,
    phone: typeof c.phone === 'string' ? c.phone : '',
    streetAddress: typeof c.streetAddress === 'string' ? c.streetAddress : '',
    unitApt: typeof c.unitApt === 'string' ? c.unitApt : '',
    city: typeof c.city === 'string' ? c.city : '',
    state: typeof c.state === 'string' ? c.state : '',
    zip: typeof c.zip === 'string' ? c.zip : '',
    vehicleYear: typeof c.vehicleYear === 'string' ? c.vehicleYear : '',
    vehicleMake: typeof c.vehicleMake === 'string' ? c.vehicleMake : '',
    vehicleModel: typeof c.vehicleModel === 'string' ? c.vehicleModel : '',
    petName: typeof c.petName === 'string' ? c.petName : '',
    petSpecies: typeof c.petSpecies === 'string' ? c.petSpecies : '',
    petBreed: typeof c.petBreed === 'string' ? c.petBreed : '',
    petSize: typeof c.petSize === 'string' ? c.petSize : '',
    notes: typeof c.notes === 'string' ? c.notes : '',
  };
}

function parseStoredBookingCheckoutPayload(
  raw: unknown
): StoredBookingCheckoutPayload | null {
  if (raw == null || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const customer = p.customer as Record<string, unknown> | undefined;
  const businessId =
    typeof p.businessId === 'string' ? p.businessId.trim() : '';
  const businessSlug =
    typeof p.businessSlug === 'string' ? p.businessSlug.trim() : '';
  const serviceName =
    typeof p.serviceName === 'string' ? p.serviceName.trim() : '';
  const scheduledDate =
    typeof p.scheduledDate === 'string' ? p.scheduledDate.trim() : '';
  const startTime = typeof p.startTime === 'string' ? p.startTime.trim() : '';
  const durationMinutesRaw = p.durationMinutes;
  const durationMinutes =
    typeof durationMinutesRaw === 'number' &&
    Number.isFinite(durationMinutesRaw)
      ? Math.round(durationMinutesRaw)
      : NaN;
  const fullName =
    typeof customer?.fullName === 'string' ? customer.fullName.trim() : '';
  const email =
    typeof customer?.email === 'string' ? customer.email.trim() : '';
  const totalPriceRaw = p.totalPriceCents;
  const totalPriceCents =
    typeof totalPriceRaw === 'number' && Number.isFinite(totalPriceRaw)
      ? Math.max(0, Math.round(totalPriceRaw))
      : NaN;
  const requiredRaw = p.requiredOnlineAmountCents;
  const requiredOnlineAmountCents =
    typeof requiredRaw === 'number' && Number.isFinite(requiredRaw)
      ? Math.max(0, Math.round(requiredRaw))
      : NaN;
  const paymentMethodSelected = p.paymentMethodSelected;
  const method =
    paymentMethodSelected === 'pay_now' ||
    paymentMethodSelected === 'pay_in_person' ||
    paymentMethodSelected === 'none'
      ? paymentMethodSelected
      : null;
  const customerServiceLocationRaw = p.customerServiceLocation;
  const customerServiceLocation =
    customerServiceLocationRaw === 'mobile' ||
    customerServiceLocationRaw === 'shop'
      ? customerServiceLocationRaw
      : undefined;
  const serviceLocationTypeRaw = p.serviceLocationType;
  const serviceLocationType =
    serviceLocationTypeRaw === 'mobile' || serviceLocationTypeRaw === 'shop'
      ? serviceLocationTypeRaw
      : undefined;
  if (
    !businessId ||
    !businessSlug ||
    !serviceName ||
    !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) ||
    !/^\d{1,2}:\d{2}$/.test(startTime) ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes < 1 ||
    !fullName ||
    !Number.isFinite(totalPriceCents) ||
    !Number.isFinite(requiredOnlineAmountCents) ||
    !method
  ) {
    return null;
  }
  return {
    businessId,
    businessSlug,
    serviceId: typeof p.serviceId === 'string' ? p.serviceId.trim() : undefined,
    serviceName,
    servicePriceOptionLabel:
      typeof p.servicePriceOptionLabel === 'string'
        ? p.servicePriceOptionLabel.trim()
        : undefined,
    servicePriceCents:
      typeof p.servicePriceCents === 'number' &&
      Number.isFinite(p.servicePriceCents)
        ? Math.max(0, Math.round(p.servicePriceCents))
        : undefined,
    selectedAddOns: Array.isArray(p.selectedAddOns)
      ? (p.selectedAddOns as StoredBookingCheckoutPayload['selectedAddOns'])
      : undefined,
    durationMinutes,
    scheduledDate,
    startTime,
    customer: {
      fullName,
      email,
      phone: typeof customer?.phone === 'string' ? customer.phone : '',
      streetAddress:
        typeof customer?.streetAddress === 'string'
          ? customer.streetAddress
          : '',
      unitApt: typeof customer?.unitApt === 'string' ? customer.unitApt : '',
      city: typeof customer?.city === 'string' ? customer.city : '',
      state: typeof customer?.state === 'string' ? customer.state : '',
      zip: typeof customer?.zip === 'string' ? customer.zip : '',
      vehicleYear:
        typeof customer?.vehicleYear === 'string' ? customer.vehicleYear : '',
      vehicleMake:
        typeof customer?.vehicleMake === 'string' ? customer.vehicleMake : '',
      vehicleModel:
        typeof customer?.vehicleModel === 'string' ? customer.vehicleModel : '',
      petName: typeof customer?.petName === 'string' ? customer.petName : '',
      petSpecies:
        typeof customer?.petSpecies === 'string' ? customer.petSpecies : '',
      petBreed: typeof customer?.petBreed === 'string' ? customer.petBreed : '',
      petSize: typeof customer?.petSize === 'string' ? customer.petSize : '',
      notes: typeof customer?.notes === 'string' ? customer.notes : '',
    },
    totalPriceCents,
    requiredOnlineAmountCents,
    taxRateBps:
      typeof p.taxRateBps === 'number' && Number.isFinite(p.taxRateBps)
        ? Math.max(0, Math.round(p.taxRateBps))
        : 0,
    taxCents:
      typeof p.taxCents === 'number' && Number.isFinite(p.taxCents)
        ? Math.max(0, Math.round(p.taxCents))
        : 0,
    paymentMethodSelected: method,
    depositType:
      p.depositType === 'fixed' || p.depositType === 'percent'
        ? p.depositType
        : null,
    depositValue:
      typeof p.depositValue === 'number' && Number.isFinite(p.depositValue)
        ? Math.max(0, Math.round(p.depositValue))
        : null,
    customerServiceLocation,
    serviceLocationType,
    promoCode:
      typeof p.promoCode === 'string'
        ? normalizeEnteredPromoCode(p.promoCode) || undefined
        : undefined,
    referralSource: parseBookingReferralSource(p.referralSource),
    ...(Array.isArray(p.jobs)
      ? { jobs: p.jobs as CreateBookingJobItem[] }
      : {}),
    agreedToNotifications:
      p.agreedToNotifications === false
        ? false
        : p.agreedToNotifications === true
          ? true
          : undefined,
    ...(typeof p.createdByUserId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      p.createdByUserId.trim()
    )
      ? { createdByUserId: p.createdByUserId.trim() }
      : {}),
  };
}

export async function POST(request: NextRequest) {
  const isConnectWebhookPath = request.nextUrl.pathname.endsWith(
    '/api/stripe/webhook-connect'
  );
  const primarySecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const connectSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET?.trim();
  const candidateSecrets = isConnectWebhookPath
    ? [connectSecret, primarySecret].filter(
        (s): s is string => typeof s === 'string' && s.length > 0
      )
    : [primarySecret].filter(
        (s): s is string => typeof s === 'string' && s.length > 0
      );
  if (candidateSecrets.length === 0) {
    console.error(
      isConnectWebhookPath
        ? 'Stripe connect webhook secret is not set (STRIPE_CONNECT_WEBHOOK_SECRET)'
        : 'STRIPE_WEBHOOK_SECRET is not set'
    );
    return NextResponse.json(
      { error: 'Webhook secret not configured' },
      { status: 500 }
    );
  }

  let body: string;
  try {
    body = await request.text();
  } catch (e) {
    console.error('Stripe webhook: failed to read body', e);
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const headersList = await headers();
  const signature = headersList.get('stripe-signature');
  if (!signature) {
    return NextResponse.json(
      { error: 'Missing stripe-signature' },
      { status: 400 }
    );
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripePlatform();
    let parsedEvent: Stripe.Event | null = null;
    let lastErr: unknown = null;
    for (const secret of candidateSecrets) {
      try {
        parsedEvent = stripe.webhooks.constructEvent(body, signature, secret);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!parsedEvent) {
      throw lastErr ?? new Error('Webhook signature verification failed');
    }
    event = parsedEvent;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Stripe webhook signature verification failed:', message);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();

  // Only process and persist idempotency for events we handle; ignore the rest (return 200 so Stripe doesn't retry)
  if (event.type === 'checkout.session.completed') {
    // Idempotency: process this event only once
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        // Unique violation = already processed (e.g. Stripe retry)
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.kind === 'quote_checkout') {
      try {
        await applyQuoteCheckoutCompleted(supabase, session);
      } catch (error) {
        console.error('[quote-checkout] webhook failed', error);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any)
          .from('stripe_webhook_events')
          .delete()
          .eq('event_id', event.id);
        return NextResponse.json(
          { error: 'Quote checkout failed' },
          { status: 500 }
        );
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const isBookingCheckout = session.metadata?.kind === 'booking_checkout';
    if (isBookingCheckout) {
      logBookingCheckoutStage('checkout.session.completed.received', {
        eventId: event.id,
        sessionId: session.id,
      });
      logBookingWebhook('checkout.session.completed received', {
        eventId: event.id,
        sessionId: session.id,
      });
      const checkoutSessionRowId =
        typeof session.metadata?.bookingCheckoutSessionId === 'string'
          ? session.metadata.bookingCheckoutSessionId.trim()
          : '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const checkoutSessionQuery = (supabase as any)
        .from('booking_checkout_sessions')
        .select('*');
      let checkoutSessionRow: Record<string, unknown> | null = null;
      if (checkoutSessionRowId) {
        const { data } = await checkoutSessionQuery
          .eq('id', checkoutSessionRowId)
          .maybeSingle();
        checkoutSessionRow = (data as Record<string, unknown> | null) ?? null;
      }
      if (!checkoutSessionRow) {
        const { data } = await checkoutSessionQuery
          .eq('stripe_checkout_session_id', session.id)
          .maybeSingle();
        checkoutSessionRow = (data as Record<string, unknown> | null) ?? null;
      }
      if (!checkoutSessionRow) {
        logBookingCheckoutStage('checkout_session_row.missing', {
          eventId: event.id,
          sessionId: session.id,
        });
        logBookingWebhook('missing booking_checkout_sessions row', {
          sessionId: session.id,
          checkoutSessionRowId,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }
      const bookingPayload = parseStoredBookingCheckoutPayload(
        checkoutSessionRow.booking_payload
      );
      if (!bookingPayload) {
        logBookingCheckoutStage('booking_payload.invalid', {
          eventId: event.id,
          sessionId: session.id,
          checkoutSessionRowId: String(checkoutSessionRow.id),
        });
        console.error(
          '[booking-checkout:webhook] invalid booking_payload for row',
          checkoutSessionRow.id
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any)
          .from('booking_checkout_sessions')
          .update({ status: 'failed' })
          .eq('id', checkoutSessionRow.id);
        return NextResponse.json({ received: true }, { status: 200 });
      }
      const stripeCollectedEmail = stripeCheckoutCollectedEmail(session);
      const resolvedCustomerEmail =
        bookingPayload.customer.email.trim() || stripeCollectedEmail;
      const amountPaidCents =
        typeof session.amount_total === 'number' ? session.amount_total : 0;
      const expectedAmountCents =
        typeof checkoutSessionRow.expected_amount_cents === 'number'
          ? checkoutSessionRow.expected_amount_cents
          : bookingPayload.requiredOnlineAmountCents;
      if (amountPaidCents !== expectedAmountCents) {
        logBookingCheckoutStage('amount_mismatch', {
          eventId: event.id,
          sessionId: session.id,
          checkoutSessionRowId: String(checkoutSessionRow.id),
        });
        logBookingWebhook('amount mismatch', {
          rowId: checkoutSessionRow.id,
          sessionId: session.id,
          expectedAmountCents,
          amountPaidCents,
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any)
          .from('booking_checkout_sessions')
          .update({
            status: 'failed',
            actual_amount_cents: amountPaidCents,
            stripe_payment_intent_id:
              typeof session.payment_intent === 'string'
                ? session.payment_intent
                : null,
          })
          .eq('id', checkoutSessionRow.id);
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const { data: capProfileRow, error: capProfileError } = await supabase
        .from('business_profiles')
        .select(
          'id, profile_id, free_bookings_month, free_bookings_count, business_name, service_location_mode, service_area, business_zip, shop_street_address, shop_unit, shop_city, shop_state, shop_zip'
        )
        .eq('id', bookingPayload.businessId.trim())
        .maybeSingle();

      if (capProfileError || !capProfileRow) {
        logBookingCheckoutStage('business_profile.missing_for_cap', {
          eventId: event.id,
          sessionId: session.id,
          checkoutSessionRowId: String(checkoutSessionRow.id),
        });
        console.error(
          '[booking-checkout:webhook] business profile not found for cap',
          capProfileError,
          bookingPayload.businessId
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any)
          .from('booking_checkout_sessions')
          .update({ status: 'failed' })
          .eq('id', checkoutSessionRow.id);
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const capProfile = capProfileRow as {
        id: string;
        profile_id: string | null;
        free_bookings_month: string | null;
        free_bookings_count: number | null;
        business_name: string | null;
        service_location_mode: string | null;
        service_area: string | null;
        business_zip: string | null;
        shop_street_address: string | null;
        shop_unit: string | null;
        shop_city: string | null;
        shop_state: string | null;
        shop_zip: string | null;
      };

      const practiceBooking = !(await businessHasAnyBooking(
        supabase,
        capProfile.id
      ));
      if (!practiceBooking) {
        const freeTierCap = await enforceFreeTierBookingCapBeforeCreate(
          supabase,
          capProfile
        );
        if (!freeTierCap.ok) {
          logBookingCheckoutStage('free_tier_booking_cap', {
            eventId: event.id,
            sessionId: session.id,
            checkoutSessionRowId: String(checkoutSessionRow.id),
          });
          console.warn('[booking-checkout:webhook] free tier cap', {
            businessId: bookingPayload.businessId,
            sessionId: session.id,
          });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase as any)
            .from('booking_checkout_sessions')
            .update({ status: 'failed' })
            .eq('id', checkoutSessionRow.id);
          return NextResponse.json({ received: true }, { status: 200 });
        }
      }

      const optionLabel = bookingPayload.servicePriceOptionLabel?.trim();
      const storedServiceName = optionLabel
        ? `${bookingPayload.serviceName.trim()} — ${optionLabel}`
        : bookingPayload.serviceName.trim();
      const serviceLocation = buildPublicBookingServiceLocation(capProfile);
      const locationResolved = resolveEffectiveCustomerServiceLocation(
        serviceLocation.mode,
        clientServiceLocationChoice(bookingPayload)
      );
      const effectiveLocationType =
        locationResolved.effective ??
        (serviceLocation.mode === 'shop_only' ? 'shop' : 'mobile');

      const parsedJobsResult = Array.isArray(bookingPayload.jobs)
        ? parseOwnerManualBookingJobs(bookingPayload.jobs)
        : null;
      const parsedJobs =
        parsedJobsResult?.ok &&
        parsedJobsResult.jobs.length >= 1 &&
        parsedJobsResult.jobs.length <= PUBLIC_BOOKING_MAX_JOBS &&
        parsedJobsResult.jobs.every(j => j.serviceId)
          ? parsedJobsResult.jobs
          : null;

      const selectedAddOnsForEmail = parsedJobs
        ? appointmentMoneyFieldsFromJobs(parsedJobs).selectedAddOns
        : (bookingPayload.selectedAddOns ?? []);
      const basePriceForEmail = parsedJobs
        ? appointmentMoneyFieldsFromJobs(parsedJobs).servicePriceCents
        : (bookingPayload.servicePriceCents ?? 0);
      const visitGross = parsedJobs
        ? sumJobGrossCents(parsedJobs)
        : basePriceForEmail +
          selectedAddOnsForEmail.reduce(
            (sum, addOn) => sum + (addOn.priceCents ?? 0),
            0
          );
      const totalPriceCentsForEmail = visitGross;
      const durationMinutes = parsedJobs
        ? sumJobDurationMinutes(parsedJobs)
        : bookingPayload.durationMinutes;
      const serviceNameForBooking = parsedJobs
        ? appointmentServiceNameSummary(parsedJobs)
        : storedServiceName;
      const jobDetails = parsedJobs ? toBookingJobDetails(parsedJobs) : null;
      const singleCatalogServiceId = parsedJobs
        ? parsedJobs.length === 1
          ? (parsedJobs[0].serviceId ?? null)
          : null
        : bookingPayload.serviceId;
      const singleVehicle =
        parsedJobs &&
        parsedJobs.length === 1 &&
        (parsedJobs[0].vehicle.year ||
          parsedJobs[0].vehicle.make ||
          parsedJobs[0].vehicle.model)
          ? parsedJobs[0].vehicle
          : null;
      const customerForCreate = customerFormFromCheckoutStored(
        bookingPayload.customer
      );
      if (parsedJobs) {
        customerForCreate.vehicleYear = singleVehicle?.year ?? '';
        customerForCreate.vehicleMake = singleVehicle?.make ?? '';
        customerForCreate.vehicleModel = singleVehicle?.model ?? '';
      }

      const { ownerHasPro } = await resolvePublicBookingFreeTierGate(supabase, {
        profileId: capProfile.profile_id,
        freeBookingsCount: capProfile.free_bookings_count,
      });
      const enteredPromoCode = normalizeEnteredPromoCode(
        bookingPayload.promoCode
      );
      const discountResolved = await resolveBookingDiscountSnapshot(supabase, {
        businessId: bookingPayload.businessId,
        ownerHasPro,
        serviceDateYmd: bookingPayload.scheduledDate,
        subtotalCents: totalPriceCentsForEmail,
        promoCode: enteredPromoCode || null,
        customerPhone: bookingPayload.customer.phone,
        customerEmail: bookingPayload.customer.email,
      });

      let discountSnapshot = discountResolved.ok
        ? discountResolved.snapshot
        : null;
      if (!discountResolved.ok) {
        if (enteredPromoCode) {
          console.warn(
            '[booking-checkout:webhook] promo invalid after pay; using sale/none',
            {
              error: discountResolved.error,
              bookingBusinessId: bookingPayload.businessId,
            }
          );
        }
        const saleFallback = await resolveBookingDiscountSnapshot(supabase, {
          businessId: bookingPayload.businessId,
          ownerHasPro,
          serviceDateYmd: bookingPayload.scheduledDate,
          subtotalCents: totalPriceCentsForEmail,
          promoCode: null,
        });
        discountSnapshot = saleFallback.ok ? saleFallback.snapshot : null;
      }

      const checkoutSmsOptIn =
        bookingPayload.agreedToNotifications === false ? false : true;

      const createdBooking = await createBooking(supabase, {
        businessId: bookingPayload.businessId,
        businessSlug: bookingPayload.businessSlug,
        bookingSource: 'public',
        referralSource: bookingPayload.referralSource ?? null,
        serviceId: singleCatalogServiceId,
        serviceName: serviceNameForBooking,
        servicePriceCents: basePriceForEmail,
        selectedAddOns: selectedAddOnsForEmail,
        durationMinutes,
        scheduledDate: bookingPayload.scheduledDate,
        startTime: bookingPayload.startTime,
        customer: customerForCreate,
        serviceLocationType: resolvePersistedBookingServiceLocationType({
          clientChoice: effectiveLocationType,
          businessMode: serviceLocation.mode,
        }),
        discountSnapshot,
        smsOptIn: checkoutSmsOptIn,
        createdByUserId: bookingPayload.createdByUserId ?? null,
        isTest: practiceBooking,
        ...(jobDetails
          ? {
              jobDetails,
              visitJobCount: parsedJobs!.length,
            }
          : {}),
      });
      logBookingCheckoutStage('booking.created', {
        eventId: event.id,
        sessionId: session.id,
        checkoutSessionRowId: String(checkoutSessionRow.id),
        bookingId: createdBooking.id,
      });
      const taxCents = bookingPayload.taxCents ?? 0;
      const jobTotalCents = bookingPayload.totalPriceCents + taxCents;
      const remainingCents = Math.max(jobTotalCents - amountPaidCents, 0);
      const paymentStatus = remainingCents > 0 ? 'deposit_paid' : 'paid_full';
      const currencyCode =
        typeof session.currency === 'string' && session.currency.trim()
          ? session.currency.trim().toLowerCase()
          : 'usd';
      const hasPriceLineItems =
        basePriceForEmail > 0 || selectedAddOnsForEmail.length > 0;
      const emailServiceLocation = buildAvailabilityBookingEmailServiceLocation(
        {
          effectiveType: effectiveLocationType,
          shopAddressLabel: serviceLocation.shopAddressLabel,
          customerStreet: bookingPayload.customer.streetAddress,
          customerUnit: bookingPayload.customer.unitApt,
          customerCity: bookingPayload.customer.city,
          customerState: bookingPayload.customer.state,
          customerZip: bookingPayload.customer.zip,
        }
      );
      const profileId = capProfile.profile_id ?? null;
      const businessDisplayName =
        capProfile.business_name?.trim() || bookingPayload.businessSlug;
      const jobCount = parsedJobs?.length ?? 1;
      const emailJobs = parsedJobs?.map(job => ({
        serviceName: job.serviceName,
        servicePriceOptionLabel:
          job.servicePriceOptionLabel?.trim() || undefined,
        servicePriceCents: job.servicePriceCents,
        selectedAddOns: job.selectedAddOns,
        durationMinutes: job.durationMinutes,
        customerVehicleYear: job.vehicle.year || undefined,
        customerVehicleMake: job.vehicle.make || undefined,
        customerVehicleModel: job.vehicle.model || undefined,
        customerPetName: job.pet?.name || undefined,
        customerPetSpecies: job.pet?.species || undefined,
        customerPetBreed: job.pet?.breed || undefined,
        customerPetSize: job.pet?.size || undefined,
        totalPriceCents: jobGrossCents(job),
      }));
      const availabilityEmailPayload: AvailabilityBookingNotificationPayload = {
        customerName: bookingPayload.customer.fullName.trim(),
        customerEmail: resolvedCustomerEmail,
        customerPhone: bookingPayload.customer.phone?.trim(),
        customerVehicleYear: customerForCreate.vehicleYear?.trim() || undefined,
        customerVehicleMake: customerForCreate.vehicleMake?.trim() || undefined,
        customerVehicleModel:
          customerForCreate.vehicleModel?.trim() || undefined,
        customerPetName: customerForCreate.petName?.trim() || undefined,
        customerPetSpecies: customerForCreate.petSpecies?.trim() || undefined,
        customerPetBreed: customerForCreate.petBreed?.trim() || undefined,
        customerPetSize: customerForCreate.petSize?.trim() || undefined,
        serviceName:
          jobCount > 1 ? `${jobCount} jobs` : serviceNameForBooking.trim(),
        servicePriceOptionLabel: parsedJobs
          ? undefined
          : optionLabel || undefined,
        scheduledDate: bookingPayload.scheduledDate,
        startTime: bookingPayload.startTime,
        durationMinutes,
        servicePriceCents: basePriceForEmail,
        selectedAddOns: selectedAddOnsForEmail,
        totalPriceCents: totalPriceCentsForEmail,
        ...(emailJobs ? { jobs: emailJobs } : {}),
        ...(discountSnapshot
          ? {
              discount: {
                label: discountSnapshot.discountLabel,
                discountCents: discountSnapshot.discountCents,
                estimatedTotalCents:
                  discountSnapshot.subtotalCents -
                  discountSnapshot.discountCents,
              },
            }
          : {}),
        ...(salesTaxEmailLine(bookingPayload.taxRateBps ?? 0, taxCents)
          ? {
              salesTax: salesTaxEmailLine(
                bookingPayload.taxRateBps ?? 0,
                taxCents
              )!,
            }
          : {}),
        paymentSummary: buildStripeCheckoutPaymentSummary({
          paymentStatus,
          amountPaidCents,
          remainingCents,
          totalPriceCents: jobTotalCents,
          currency: currencyCode,
          hasPriceLineItems,
        }),
        serviceLocation: emailServiceLocation,
        customerNotes: bookingPayload.customer.notes?.trim() || undefined,
      };
      const hubUrl = await resolveAppointmentHubUrl(supabase, {
        visitId: createdBooking.visitId || createdBooking.id,
        businessId: bookingPayload.businessId,
      });
      if (hubUrl) availabilityEmailPayload.hubUrl = hubUrl;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('booking_payments').insert({
        booking_id: createdBooking.id,
        business_id: bookingPayload.businessId,
        provider: 'stripe',
        payment_status: paymentStatus,
        payment_method_selected: bookingPayload.paymentMethodSelected,
        currency: currencyCode,
        total_amount_cents: jobTotalCents,
        required_online_amount_cents: bookingPayload.requiredOnlineAmountCents,
        paid_online_amount_cents: amountPaidCents,
        remaining_amount_cents: remainingCents,
        tax_rate_bps: bookingPayload.taxRateBps ?? 0,
        tax_cents: taxCents,
        deposit_type: bookingPayload.depositType,
        deposit_value: bookingPayload.depositValue,
        last_checkout_session_id: session.id,
        stripe_payment_intent_id:
          typeof session.payment_intent === 'string'
            ? session.payment_intent
            : null,
        paid_at: new Date().toISOString(),
      });
      logBookingCheckoutStage('booking_payment.inserted', {
        eventId: event.id,
        sessionId: session.id,
        bookingId: createdBooking.id,
        paymentStatus,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any)
        .from('booking_checkout_sessions')
        .update({
          status: 'completed',
          booking_id: createdBooking.id,
          actual_amount_cents: amountPaidCents,
          stripe_checkout_session_id: session.id,
          stripe_payment_intent_id:
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : null,
          completed_at: new Date().toISOString(),
        })
        .eq('id', checkoutSessionRow.id);
      logBookingCheckoutStage('checkout_session.completed', {
        eventId: event.id,
        sessionId: session.id,
        checkoutSessionRowId: String(checkoutSessionRow.id),
        bookingId: createdBooking.id,
        paymentStatus,
      });
      logBookingWebhook('booking created from webhook success', {
        eventId: event.id,
        sessionId: session.id,
        bookingId: createdBooking.id,
        paymentStatus,
        amountPaidCents,
        remainingCents,
      });

      const bookingCheckoutNotifyContext = {
        eventId: event.id,
        sessionId: session.id,
        bookingId: createdBooking.id,
        businessId: bookingPayload.businessId,
        customerId: createdBooking.customerId,
        profileId,
        customerName: bookingPayload.customer.fullName.trim(),
        customerPhone: bookingPayload.customer.phone?.trim(),
        storedServiceName,
        scheduledDate: bookingPayload.scheduledDate,
        startTime: bookingPayload.startTime,
        availabilityEmailPayload,
        resolvedCustomerEmail,
        businessDisplayName,
        smsOptIn: checkoutSmsOptIn,
      };
      after(async () => {
        try {
          await notifyOwnerForAvailabilityBookingCreated(supabase, {
            profileId: bookingCheckoutNotifyContext.profileId,
            bookingId: bookingCheckoutNotifyContext.bookingId,
            customerName: bookingCheckoutNotifyContext.customerName,
            serviceSummaryLine: bookingCheckoutNotifyContext.storedServiceName,
            scheduledDate: bookingCheckoutNotifyContext.scheduledDate,
            emailPayload: bookingCheckoutNotifyContext.availabilityEmailPayload,
          });
          logBookingCheckoutStage('owner_notified', {
            eventId: bookingCheckoutNotifyContext.eventId,
            sessionId: bookingCheckoutNotifyContext.sessionId,
            bookingId: bookingCheckoutNotifyContext.bookingId,
          });
          if (bookingCheckoutNotifyContext.resolvedCustomerEmail) {
            try {
              await sendAvailabilityBookingCustomerConfirmationEmail(
                bookingCheckoutNotifyContext.resolvedCustomerEmail,
                bookingCheckoutNotifyContext.businessDisplayName,
                bookingCheckoutNotifyContext.availabilityEmailPayload
              );
              logBookingCheckoutStage('customer_email.sent', {
                eventId: bookingCheckoutNotifyContext.eventId,
                sessionId: bookingCheckoutNotifyContext.sessionId,
                bookingId: bookingCheckoutNotifyContext.bookingId,
              });
            } catch {
              logBookingCheckoutStage('customer_email.failed', {
                eventId: bookingCheckoutNotifyContext.eventId,
                sessionId: bookingCheckoutNotifyContext.sessionId,
                bookingId: bookingCheckoutNotifyContext.bookingId,
              });
            }
          }
          // SMS ping + email details when both exist (complementary channels).
          if (
            bookingCheckoutNotifyContext.customerPhone &&
            bookingCheckoutNotifyContext.smsOptIn
          ) {
            const smsResult = await sendAndRecordSms({
              admin: supabase,
              businessId: bookingCheckoutNotifyContext.businessId,
              bookingId: bookingCheckoutNotifyContext.bookingId,
              customerId: bookingCheckoutNotifyContext.customerId,
              type: 'booking_confirmation',
              to: bookingCheckoutNotifyContext.customerPhone,
              message: buildBookingConfirmedSms({
                businessName: bookingCheckoutNotifyContext.businessDisplayName,
                scheduledDate: bookingCheckoutNotifyContext.scheduledDate,
                startTime: bookingCheckoutNotifyContext.startTime,
                hubUrl:
                  bookingCheckoutNotifyContext.availabilityEmailPayload.hubUrl,
              }),
              dedupeKey: `${bookingCheckoutNotifyContext.bookingId}:booking_confirmation`,
              correlationId: bookingCheckoutNotifyContext.eventId,
            });
            logBookingCheckoutStage(
              smsResult.sent ? 'customer_sms.sent' : 'customer_sms.failed',
              {
                eventId: bookingCheckoutNotifyContext.eventId,
                sessionId: bookingCheckoutNotifyContext.sessionId,
                bookingId: bookingCheckoutNotifyContext.bookingId,
              }
            );
          } else if (
            bookingCheckoutNotifyContext.customerPhone &&
            !bookingCheckoutNotifyContext.smsOptIn
          ) {
            logBookingCheckoutStage('customer_sms.skipped_opt_out', {
              eventId: bookingCheckoutNotifyContext.eventId,
              sessionId: bookingCheckoutNotifyContext.sessionId,
              bookingId: bookingCheckoutNotifyContext.bookingId,
            });
          }
        } catch (err) {
          console.error(
            '[booking-checkout:webhook] deferred owner/customer notify failed',
            err
          );
        }
      });

      return NextResponse.json({ received: true }, { status: 200 });
    }

    if (session.metadata?.kind === 'maintenance_enrollment') {
      const enrollmentId =
        typeof session.metadata?.maintenanceEnrollmentId === 'string'
          ? session.metadata.maintenanceEnrollmentId.trim()
          : '';
      const expectedRaw = session.metadata?.expectedAmountCents;
      const expectedAmountCents =
        typeof expectedRaw === 'string'
          ? parseInt(expectedRaw, 10)
          : typeof expectedRaw === 'number'
            ? Math.round(expectedRaw)
            : NaN;

      if (!enrollmentId || !Number.isFinite(expectedAmountCents)) {
        console.error(
          '[maintenance:webhook] checkout.session.completed missing metadata',
          { eventId: event.id, sessionId: session.id }
        );
        return NextResponse.json({ received: true }, { status: 200 });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: maintRow, error: maintLoadErr } = await (supabase as any)
        .from('maintenance_enrollments')
        .select(
          'id, status, payment_status, price_cents, stripe_checkout_session_id, anchor_date, anchor_time'
        )
        .eq('id', enrollmentId)
        .maybeSingle();

      if (maintLoadErr || !maintRow) {
        console.error('[maintenance:webhook] enrollment not found', {
          enrollmentId,
          error: maintLoadErr,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }

      if (!hasMaintenanceAnchorScheduled(maintRow)) {
        console.error('[maintenance:webhook] missing first-visit anchor', {
          enrollmentId,
          sessionId: session.id,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const rowSessionId = String(
        (maintRow as { stripe_checkout_session_id?: string | null })
          .stripe_checkout_session_id ?? ''
      ).trim();
      if (rowSessionId && rowSessionId !== session.id) {
        console.warn('[maintenance:webhook] session id mismatch', {
          enrollmentId,
          rowSessionId,
          sessionId: session.id,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const priceCents = Math.round(
        Number((maintRow as { price_cents?: number }).price_cents ?? 0)
      );
      if (priceCents !== expectedAmountCents) {
        console.error('[maintenance:webhook] metadata amount vs row mismatch', {
          enrollmentId,
          priceCents,
          expectedAmountCents,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const amountPaidCents =
        typeof session.amount_total === 'number' ? session.amount_total : 0;
      if (amountPaidCents !== expectedAmountCents) {
        console.error('[maintenance:webhook] amount mismatch', {
          enrollmentId,
          amountPaidCents,
          expectedAmountCents,
        });
        return NextResponse.json({ received: true }, { status: 200 });
      }

      const nowIso = new Date().toISOString();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- maintenance_enrollments not in generated Database types
      const maintDb = supabase as any;
      const { error: maintUpdateErr } = await maintDb
        .from('maintenance_enrollments')
        .update({
          status: 'accepted',
          accepted_at: nowIso,
          payment_status: MAINTENANCE_ENROLLMENT_PAYMENT_PAID_CARD,
          customer_selected_payment: 'card',
        })
        .eq('id', enrollmentId)
        .eq('status', 'enrolled_pending_customer')
        .eq('payment_status', 'pending');

      if (maintUpdateErr) {
        console.error('[maintenance:webhook] update failed', maintUpdateErr);
        return NextResponse.json(
          { error: 'Maintenance enrollment update failed' },
          { status: 500 }
        );
      }

      try {
        const ensured = await ensureMaintenanceEnrollmentInitialBooking(
          supabase,
          enrollmentId,
          {
            stripeCheckoutSessionId: session.id,
          }
        );
        if (!ensured.created && ensured.skippedReason) {
          console.warn('[maintenance:webhook] calendar booking not created', {
            enrollmentId,
            sessionId: session.id,
            skippedReason: ensured.skippedReason,
          });
        }
      } catch (ensureErr) {
        console.error(
          '[maintenance:webhook] ensure calendar booking failed',
          ensureErr,
          { enrollmentId, sessionId: session.id }
        );
      }

      void sendMaintenanceEnrollmentConfirmedIfApplicable(
        supabase,
        enrollmentId
      ).catch(err => {
        console.error('[maintenance:webhook] confirmation email', err);
      });

      return NextResponse.json({ received: true }, { status: 200 });
    }

    if (session.metadata?.kind === 'membership_checkout') {
      await applyMembershipCheckoutSessionCompleted(supabase, {
        event,
        session,
      });
      return NextResponse.json({ received: true }, { status: 200 });
    }

    if (session.metadata?.kind === 'customer_invoice') {
      await applyCustomerInvoiceCheckoutCompleted(supabase, {
        eventId: event.id,
        session,
      });
      return NextResponse.json({ received: true }, { status: 200 });
    }

    if (session.metadata?.kind === 'appointment_hub_deposit') {
      await applyAppointmentHubDepositCheckoutCompleted(supabase, {
        eventId: event.id,
        session,
      });
      return NextResponse.json({ received: true }, { status: 200 });
    }

    if (session.metadata?.kind === 'walkup_payment_link') {
      await applyWalkUpPaymentCheckoutCompleted(supabase, {
        event,
        session,
      });
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const userId = session.metadata?.userId as string | undefined;
    if (!userId?.trim()) {
      console.error(
        'Stripe webhook: checkout.session.completed missing metadata.userId'
      );
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const stripe = getStripePlatform();
    const applyResult = await applyPlatformProCheckoutSessionCompleted(
      supabase,
      stripe,
      session
    );
    if (!applyResult.success) {
      console.error(
        'Stripe webhook: apply platform subscription checkout failed',
        applyResult.error
      );
      return NextResponse.json(
        { error: 'Profile update failed' },
        { status: 500 }
      );
    }

    // Extra open Pro subs on this customer (e.g. leftover past_due) are
    // canceled inside applyPlatformProCheckoutSessionCompleted.

    // First paid Pro upgrade only (direct paid checkout — no trial).
    // `after()` so the stamp and welcome email are not dropped when this 200 returns.
    // Idempotency is already recorded, so Stripe will not replay a dropped call.
    scheduleProFirstPaidSideEffects(supabase, event.id, { userId });
  }

  if (event.type === 'checkout.session.async_payment_succeeded') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }

    const asyncSession = event.data.object as Stripe.Checkout.Session;
    if (asyncSession.metadata?.kind === 'appointment_hub_deposit') {
      await applyAppointmentHubDepositCheckoutCompleted(supabase, {
        eventId: event.id,
        session: asyncSession,
      });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (event.type === 'checkout.session.expired') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }

    const expiredSession = event.data.object as Stripe.Checkout.Session;
    if (expiredSession.metadata?.kind === 'walkup_payment_link') {
      await applyWalkUpPaymentCheckoutExpired(supabase, {
        event,
        session: expiredSession,
      });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (
    event.type === 'payment_intent.succeeded' ||
    event.type === 'payment_intent.canceled' ||
    event.type === 'payment_intent.payment_failed'
  ) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code !== '23505') {
        console.error('Stripe webhook idempotency insert error:', insertError);
        return NextResponse.json(
          { error: 'Idempotency check failed' },
          { status: 500 }
        );
      }
      // Duplicate event id: still apply (idempotent) in case the first
      // attempt stored the event then failed to persist payment_requests.
    }

    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    if (paymentIntent.metadata?.kind === WALKUP_PAYMENT_TAP_TO_PAY_KIND) {
      const applyResult = await applyWalkUpTapToPayPaymentIntent(supabase, {
        event,
        paymentIntent,
      });
      if ('retry' in applyResult && applyResult.retry) {
        return NextResponse.json(
          { error: 'Walk-up Tap to Pay apply failed' },
          { status: 500 }
        );
      }
    }
    if (
      event.type === 'payment_intent.succeeded' &&
      paymentIntent.metadata?.kind === 'booking_tap_to_pay'
    ) {
      const connectedAccountId =
        typeof event.account === 'string' ? event.account.trim() : '';
      if (connectedAccountId && paymentIntent.id) {
        try {
          await recordBookingTapToPayStripeFeeFromWebhook({
            admin: supabase,
            stripeAccountId: connectedAccountId,
            paymentIntentId: paymentIntent.id,
          });
        } catch (feeError) {
          console.error('[tap-to-pay] stripe fee webhook failed', feeError);
          return NextResponse.json(
            { error: 'Tap to Pay fee was not stored' },
            { status: 500 }
          );
        }
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (event.type === 'charge.updated') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: insertError } = await (supabase as any)
      .from('stripe_webhook_events')
      .insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    if (insertError && insertError.code !== '23505') {
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }

    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId =
      typeof charge.payment_intent === 'string'
        ? charge.payment_intent
        : charge.payment_intent?.id;
    const connectedAccountId =
      typeof event.account === 'string' ? event.account.trim() : '';
    if (paymentIntentId && connectedAccountId) {
      try {
        await recordBookingTapToPayStripeFeeFromWebhook({
          admin: supabase,
          stripeAccountId: connectedAccountId,
          paymentIntentId,
        });
      } catch (feeError) {
        console.error('[tap-to-pay] stripe fee webhook failed', feeError);
        return NextResponse.json(
          { error: 'Tap to Pay fee was not stored' },
          { status: 500 }
        );
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Subscription updated (renewal, status change to past_due/unpaid, etc.)
  if (event.type === 'customer.subscription.updated') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }
    const subscription = event.data.object as Stripe.Subscription;
    const subId = typeof subscription.id === 'string' ? subscription.id : null;
    if (!subId) {
      console.warn(
        '[Stripe webhook] customer.subscription.updated missing subscription id',
        { eventId: event.id }
      );
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const membershipUpdated = await applyMembershipSubscriptionLifecycle(
      supabase,
      {
        event,
        subscription,
        kind: 'updated',
      }
    );
    if (membershipUpdated.handled) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    /** Event payload can lag; use retrieve for authoritative fields + scheduled cancel detection. */
    let periodEnd = subscriptionCurrentPeriodEndUnix(subscription);
    let status = subscription.status ?? 'active';
    let cancelAtPeriodEnd =
      subscriptionIsScheduledCancelWithoutRenewal(subscription);
    let billingInterval =
      resolveBillingIntervalFromStripeSubscription(subscription);
    let subscriptionPlan = platformPlanForStripeSubscription(subscription);
    try {
      const stripe = getStripePlatform();
      const fresh = await stripe.subscriptions.retrieve(subId);
      periodEnd = subscriptionCurrentPeriodEndUnix(fresh);
      status = fresh.status;
      cancelAtPeriodEnd = subscriptionIsScheduledCancelWithoutRenewal(fresh);
      billingInterval = resolveBillingIntervalFromStripeSubscription(fresh);
      subscriptionPlan = platformPlanForStripeSubscription(fresh);
      await stampCatalogPlatformPlanMetadata(stripe, fresh, subscriptionPlan);
    } catch (retrieveErr) {
      console.warn(
        '[Stripe webhook] subscriptions.retrieve failed; using event payload',
        { eventId: event.id, stripeSubscriptionId: subId, retrieveErr }
      );
      periodEnd = subscriptionCurrentPeriodEndUnix(subscription);
      status = subscription.status ?? 'active';
      cancelAtPeriodEnd =
        subscriptionIsScheduledCancelWithoutRenewal(subscription);
    }

    const result = await syncProfileFromSubscriptionUpdated(supabase, {
      stripeSubscriptionId: subId,
      subscriptionStatus: status,
      currentPeriodEndUnix: periodEnd ?? null,
      cancelAtPeriodEnd,
      subscriptionBillingInterval: billingInterval,
      subscriptionPlan,
    });
    if (!result.success && !result.noMatchingProfile) {
      console.error(
        'Stripe webhook: syncProfileFromSubscriptionUpdated failed',
        result.error
      );
      return NextResponse.json(
        { error: 'Profile sync failed' },
        { status: 500 }
      );
    }
    if (result.noMatchingProfile) {
      console.warn(
        '[Stripe webhook] customer.subscription.updated: no profile row for subscription (skip sync)',
        { eventId: event.id, stripeSubscriptionId: subId }
      );
    }

    const stripeCustomerId =
      typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer &&
            typeof subscription.customer === 'object' &&
            'id' in subscription.customer
          ? String((subscription.customer as { id?: string }).id ?? '').trim()
          : '';
    if (stripeCustomerId) {
      try {
        const stripeClient = getStripePlatform();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: profileRow } = await (supabase as any)
          .from('profiles')
          .select('user_id, stripe_subscription_id')
          .eq('stripe_customer_id', stripeCustomerId)
          .maybeSingle();
        const preferred =
          typeof profileRow?.stripe_subscription_id === 'string'
            ? profileRow.stripe_subscription_id.trim()
            : null;
        const reconciled = await reconcileExtraPlatformProSubscriptions(
          stripeClient,
          stripeCustomerId,
          preferred
        );
        if (
          profileRow?.user_id &&
          reconciled.keeperId &&
          reconciled.keeperId !== preferred
        ) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase as any)
            .from('profiles')
            .update({
              stripe_subscription_id: reconciled.keeperId,
              updated_at: new Date().toISOString(),
            })
            .eq('user_id', profileRow.user_id);
        }
        if (reconciled.canceledIds.length) {
          console.warn(
            '[stripe:webhook] canceled extra platform Pro subscriptions',
            {
              eventId: event.id,
              customerId: stripeCustomerId.slice(-8),
              keeperIdSuffix: reconciled.keeperId?.slice(-8),
              canceledSuffixes: reconciled.canceledIds.map(id => id.slice(-8)),
            }
          );
        }
      } catch (reconcileErr) {
        console.warn(
          '[stripe:webhook] extra-subscription reconcile failed (non-blocking)',
          reconcileErr
        );
      }
    }

    if (result.noMatchingProfile) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    // Covers trial -> paid conversion (status becomes `active`). First-time only:
    // the atomic claim ensures renewals and cancel->resubscribe never re-send.
    // `after()` so the stamp and welcome email survive the webhook response.
    scheduleProFirstPaidSideEffects(supabase, event.id, {
      stripeSubscriptionId: subId,
    });
  }

  // When subscription ends (user cancelled and period ended, or payment failed etc.)
  if (event.type === 'customer.subscription.deleted') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }
    const subscription = event.data.object as Stripe.Subscription;
    const subscriptionId =
      typeof subscription.id === 'string' ? subscription.id : null;
    if (!subscriptionId) {
      console.warn(
        '[Stripe webhook] customer.subscription.deleted missing subscription id',
        { eventId: event.id }
      );
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const membershipDeleted = await applyMembershipSubscriptionLifecycle(
      supabase,
      {
        event,
        subscription,
        kind: 'deleted',
      }
    );
    if (membershipDeleted.handled) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const result = await downgradeProfileFromSubscriptionEnd(
      supabase,
      subscriptionId
    );
    if (!result.success) {
      console.error(
        'Stripe webhook: downgradeProfileFromSubscriptionEnd failed',
        result.error
      );
      return NextResponse.json(
        { error: 'Profile downgrade failed' },
        { status: 500 }
      );
    }
  }

  // Membership invoice paid (Connect). Platform Pro does not need this path today.
  if (event.type === 'invoice.paid') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }
    const invoice = event.data.object as Stripe.Invoice;
    await applyMembershipInvoiceEvent(supabase, {
      event,
      invoice,
      kind: 'paid',
    });
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Recurring Pro payment failed — sync profile + email owner once per episode.
  if (event.type === 'invoice.payment_failed') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: insertError } = await (supabase as any)
        .from('stripe_webhook_events')
        .insert({
          event_id: event.id,
          event_type: event.type,
          processed_at: new Date().toISOString(),
        });
      if (insertError) {
        if (insertError.code === '23505') {
          return NextResponse.json({ received: true }, { status: 200 });
        }
        console.error('Stripe webhook idempotency insert error:', insertError);
        return NextResponse.json(
          { error: 'Idempotency check failed' },
          { status: 500 }
        );
      }
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }
    const invoice = event.data.object as Stripe.Invoice;

    const membershipInvoiceFailed = await applyMembershipInvoiceEvent(
      supabase,
      {
        event,
        invoice,
        kind: 'payment_failed',
      }
    );
    if (membershipInvoiceFailed.handled) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    // Stripe API 2025+ / SDK v20: sub id may be on parent.subscription_details.
    const subscriptionId = stripeSubscriptionIdFromInvoice(invoice);
    if (subscriptionId) {
      try {
        const stripe = getStripePlatform();
        const retrieved = await stripe.subscriptions.retrieve(subscriptionId);
        const subscription = retrieved;
        const periodEnd = subscriptionCurrentPeriodEndUnix(subscription);
        const syncResult = await syncProfileFromSubscriptionUpdated(supabase, {
          stripeSubscriptionId: subscriptionId,
          subscriptionStatus: subscription.status,
          currentPeriodEndUnix: periodEnd ?? null,
          cancelAtPeriodEnd:
            subscriptionIsScheduledCancelWithoutRenewal(subscription),
          subscriptionBillingInterval:
            resolveBillingIntervalFromStripeSubscription(subscription),
          subscriptionPlan: platformPlanForStripeSubscription(subscription),
          // Don't let a transient `active` status here clear the failure guard —
          // recovery is handled by the `customer.subscription.updated` path.
          resetPaymentFailedFlagOnGrant: false,
        });
        if (!syncResult.success) {
          console.error(
            'Stripe webhook: sync after invoice.payment_failed failed',
            syncResult.error
          );
        }
      } catch (e) {
        console.error(
          'Stripe webhook: retrieve subscription after payment_failed failed',
          e
        );
      }

      // Tell the owner once per failure episode (Stripe retries fire this event
      // repeatedly; the atomic claim inside guards against re-sending).
      // Use `after()` so Resend isn't dropped when the webhook response finishes.
      const invoiceCustomerEmail =
        typeof invoice.customer_email === 'string'
          ? invoice.customer_email
          : null;
      after(async () => {
        try {
          const result = await notifyPaymentFailedOnce(supabase, {
            stripeSubscriptionId: subscriptionId,
            invoiceCustomerEmail,
          });
          if (!result.sent) {
            console.warn('[stripe:webhook] payment failed email skipped', {
              eventId: event.id,
              reason: result.skippedReason ?? result.error ?? 'unknown',
            });
          }
        } catch (err) {
          console.error('[stripe:webhook] payment failed email', err);
        }
      });
    } else {
      console.warn(
        '[Stripe webhook] invoice.payment_failed no subscription on invoice',
        { eventId: event.id }
      );
    }
  }

  if (
    event.type === 'charge.refunded' ||
    event.type === 'refund.updated' ||
    event.type === 'refund.failed'
  ) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('stripe_webhook_events').insert({
        event_id: event.id,
        event_type: event.type,
        processed_at: new Date().toISOString(),
      });
    } catch (insertError: unknown) {
      const code = (insertError as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      console.error('Stripe webhook idempotency insert error:', insertError);
      return NextResponse.json(
        { error: 'Idempotency check failed' },
        { status: 500 }
      );
    }

    const stripeAccountId =
      typeof event.account === 'string' ? event.account.trim() : '';
    try {
      if (event.type === 'charge.refunded') {
        await applyBookingDepositRefundWebhook(supabase, {
          eventId: event.id,
          stripeAccountId,
          charge: event.data.object as Stripe.Charge,
        });
      } else {
        await applyBookingDepositRefundWebhook(supabase, {
          eventId: event.id,
          stripeAccountId,
          refund: event.data.object as Stripe.Refund,
        });
      }
    } catch (refundError) {
      console.error('[booking-refund] webhook failed', refundError);
      return NextResponse.json(
        { error: 'Refund update failed' },
        { status: 500 }
      );
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
