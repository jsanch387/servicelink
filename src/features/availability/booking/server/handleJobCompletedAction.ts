/**
 * `job_completed` booking action — Complete sheet / payment close-out.
 * See docs/sql/booking_complete_phase1_migration.sql and
 * docs/contracts/mobile-booking-job-completed.md.
 */

import {
  customerInvoiceCoversBooking,
  loadBookingPaymentCoverage,
  markSentInvoicePaidForBooking,
} from '@/features/invoices/server/syncInvoiceWithBookingPayment';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { getReviewInviteRequestId } from '@/features/reviews/server/reviewInviteRouteLog';
import { isSmsOutboundEnabled } from '@/features/sms/config/isSmsOutboundEnabled';
import { assertOwnerSmsSendRateLimits } from '@/server/rateLimit/ownerSmsSendRateLimit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { rejectJobCompletionLifecycle } from './assertJobCompletionLifecycle';
import { computeBookingAmountDue } from './computeBookingAmountDue';
import {
  JOB_COMPLETED_ACTION,
  type JobCompletedSuccessResponse,
} from './jobCompletedTypes';
import {
  buildJobCompletedTrace,
  logJobCompletedFinished,
  logJobCompletedStage,
} from './jobCompletedRouteLog';
import {
  JOB_COMPLETED_CLIENT_ERROR,
  parseJobCompletedBody,
} from './parseJobCompletedBody';
import { persistJobCompletedTransaction } from './persistJobCompletedTransaction';
import { resolveTapToPayBookingContext } from './resolveTapToPayBookingContext';
import {
  isWorkHandoffStatus,
  resolveWorkHandoffStatusForCompletion,
  type WorkHandoffStatus,
} from '../workHandoffStatus';
import { storeBookingTapToPayStripeFeeIfReported } from './storeBookingTapToPayStripeFee';
import { verifyTapToPayPaymentIntent } from './verifyTapToPayPaymentIntent';
import type { DashboardAccessContext } from '@/features/team/types/dashboardAccess';
import { actorCanAccessBooking } from '@/features/team/utils/bookingVisibility';

interface BookingForJobCompleted {
  id: string;
  business_id: string;
  status: string | null;
  job_status: string | null;
  work_handoff_status: string | null;
  service_price_cents: number | null;
  addon_details: unknown;
  job_details?: unknown | null;
  discount_source?: string | null;
  discount_type?: string | null;
  discount_value?: number | null;
  discount_cents?: number | null;
  assigned_user_id?: string | null;
}

interface BookingPaymentsRow {
  paid_online_amount_cents: number | null;
  tax_cents?: number | null;
  tax_rate_bps?: number | null;
  session_payment_stripe_payment_intent_id?: string | null;
}

interface JobCompletedAuth {
  user: { id: string };
  supabase: SupabaseClient;
}

/** Phone copy for the card failures this close-out is allowed to explain. */
function phoneErrorForTapVerification(error: string): string {
  if (
    error === 'Payment has not completed yet.' ||
    error === 'Payment amount does not match.'
  ) {
    return JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch;
  }
  return error;
}

function idempotentSuccess(
  workHandoffStatus: WorkHandoffStatus | null,
  invoicePublicToken: string | null
): NextResponse {
  const payload: JobCompletedSuccessResponse = {
    success: true,
    action: JOB_COMPLETED_ACTION,
    jobStatus: 'completed',
    bookingStatus: 'completed',
    workHandoffStatus: workHandoffStatus ?? 'skipped',
    invoicePublicToken,
    sms: { sent: false, messageId: null, reason: 'duplicate' },
    email: { sent: false, messageId: null, reason: null },
  };
  return NextResponse.json(payload);
}

async function loadInvoiceTokenForCompletedBooking(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  bookingId: string
): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any)
    .from('booking_invoices')
    .select('public_token')
    .eq('booking_id', bookingId)
    .maybeSingle();
  const token = (data as { public_token?: string } | null)?.public_token;
  return typeof token === 'string' && token.trim() ? token.trim() : null;
}

export async function handleJobCompletedAction(opts: {
  request: NextRequest;
  bookingId: string;
  rawBody: unknown;
  auth: JobCompletedAuth;
  business: { id: string; business_name: string | null };
  access: DashboardAccessContext;
}): Promise<NextResponse> {
  const { request, bookingId, rawBody, auth, business, access } = opts;
  const requestId = getReviewInviteRequestId(request);

  const parsed = parseJobCompletedBody(rawBody);
  const trace = buildJobCompletedTrace({
    requestId,
    bookingId,
    businessId: business.id,
  });

  if (!parsed.ok) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 400,
      reason: parsed.error,
    });
    return NextResponse.json(
      { success: false, error: parsed.error },
      { status: 400 }
    );
  }

  const { data: bookingData, error: bookingError } =
    await // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (auth.supabase as any)
      .from('bookings')
      .select(
        'id, business_id, status, job_status, work_handoff_status, service_price_cents, addon_details, job_details, discount_source, discount_type, discount_value, discount_cents, assigned_user_id'
      )
      .eq('id', bookingId)
      .maybeSingle();

  if (bookingError) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 500,
      reason: 'Could not load booking',
    });
    return NextResponse.json(
      { success: false, error: 'Could not load booking' },
      { status: 500 }
    );
  }

  const booking = bookingData as BookingForJobCompleted | null;

  if (
    !booking ||
    booking.business_id !== business.id ||
    !actorCanAccessBooking(access, booking.assigned_user_id)
  ) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 404,
      reason: 'Booking not found',
    });
    return NextResponse.json(
      { success: false, error: 'Booking not found' },
      { status: 404 }
    );
  }

  const jobStatus = (booking.job_status ?? '').trim();
  const bookingStatus = (booking.status ?? '').trim();
  const handoff = booking.work_handoff_status;

  if (jobStatus === 'completed' || bookingStatus === 'completed') {
    const requestedTapPi =
      parsed.body.sessionPayment?.method === 'tap_to_pay'
        ? parsed.body.sessionPayment.stripePaymentIntentId?.trim()
        : null;

    if (requestedTapPi) {
      // booking_payments is owner-only under RLS. This actor already passed
      // bookings.run and actorCanAccessBooking above.
      const adminForTap = createSupabaseAdminClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: completedPaymentsData } = await (adminForTap as any)
        .from('booking_payments')
        .select('session_payment_stripe_payment_intent_id')
        .eq('booking_id', bookingId)
        .maybeSingle();

      const storedTapPi = (
        completedPaymentsData as BookingPaymentsRow | null
      )?.session_payment_stripe_payment_intent_id?.trim();

      if (storedTapPi && storedTapPi !== requestedTapPi) {
        logJobCompletedStage(trace, 'rejected', {
          httpStatus: 409,
          reason: 'completed_booking_different_tap_pi',
          storedTapPi,
          requestedTapPi,
        });
        return NextResponse.json(
          {
            success: false,
            error:
              'This booking was already completed with a different payment.',
          },
          { status: 409 }
        );
      }
    }

    const admin = createSupabaseAdminClient();
    const invoicePublicToken = await loadInvoiceTokenForCompletedBooking(
      admin,
      bookingId
    );
    logJobCompletedFinished(trace, {
      duplicate: true,
      invoicePublicToken,
      smsSent: false,
      smsReason: 'duplicate',
      emailSent: false,
      emailReason: null,
      workHandoffStatus: isWorkHandoffStatus(handoff) ? handoff : undefined,
    });
    return idempotentSuccess(
      isWorkHandoffStatus(handoff) ? handoff : null,
      invoicePublicToken
    );
  }

  if (bookingStatus !== 'confirmed') {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 409,
      reason: 'Only confirmed appointments can be updated.',
      bookingStatus,
    });
    return NextResponse.json(
      {
        success: false,
        error: 'Only confirmed appointments can be updated.',
      },
      { status: 409 }
    );
  }

  const lifecycleRejectReason = rejectJobCompletionLifecycle(booking);
  if (lifecycleRejectReason) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: lifecycleRejectReason.httpStatus,
      reason: lifecycleRejectReason.error,
    });
    return NextResponse.json(
      { success: false, error: lifecycleRejectReason.error },
      { status: lifecycleRejectReason.httpStatus }
    );
  }

  const workHandoffStatus = resolveWorkHandoffStatusForCompletion(handoff);

  const adminForInvoice = createSupabaseAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: paymentsData } = await (adminForInvoice as any)
    .from('booking_payments')
    .select('paid_online_amount_cents, tax_cents, tax_rate_bps')
    .eq('booking_id', bookingId)
    .maybeSingle();

  const payments = paymentsData as BookingPaymentsRow | null;
  const sessionFees = parsed.body.sessionFees ?? [];
  const sessionPayment = parsed.body.sessionPayment;
  let sessionPaymentForDue = sessionPayment;
  let tapTipCents = 0;
  let offlineTipCents = 0;
  let tapStripeAccountId: string | null = null;

  // Door methods include the tip in amountCents. The job balance uses only
  // the pre-tip portion, so a tip on a paid visit does not look like an overpay.
  if (
    sessionPayment &&
    (sessionPayment.method === 'cash' ||
      sessionPayment.method === 'payment_app' ||
      sessionPayment.method === 'other')
  ) {
    offlineTipCents = parsed.body.tipCents ?? 0;
    sessionPaymentForDue = {
      ...sessionPayment,
      amountCents: sessionPayment.amountCents - offlineTipCents,
    };
  }

  if (sessionPayment?.method === 'tap_to_pay') {
    if (!sessionPayment.stripePaymentIntentId) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: 400,
        reason: 'Tap to Pay requires stripePaymentIntentId',
      });
      return NextResponse.json(
        {
          success: false,
          error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch,
        },
        { status: 400 }
      );
    }

    const tapCtx = await resolveTapToPayBookingContext({
      supabase: auth.supabase,
      bookingId,
      businessId: business.id,
      access,
    });
    if (!tapCtx.ok) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: tapCtx.reject.httpStatus,
        reason: tapCtx.reject.error,
      });
      return NextResponse.json(
        { success: false, error: tapCtx.reject.error },
        { status: tapCtx.reject.httpStatus }
      );
    }

    const verified = await verifyTapToPayPaymentIntent({
      bookingId,
      businessId: business.id,
      stripeAccountId: tapCtx.ctx.stripeAccountId,
      paymentIntentId: sessionPayment.stripePaymentIntentId,
    });
    if (!verified.ok) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: verified.httpStatus,
        reason: verified.error,
      });
      return NextResponse.json(
        {
          success: false,
          error: phoneErrorForTapVerification(verified.error),
        },
        { status: verified.httpStatus }
      );
    }

    if (sessionPayment.amountCents !== verified.amountCents) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: 400,
        reason: 'tap_to_pay_session_amount_mismatch',
      });
      return NextResponse.json(
        {
          success: false,
          error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch,
        },
        { status: 400 }
      );
    }

    const jobPayCents = verified.amountCents - verified.tipCents;
    if (jobPayCents < 0) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: 400,
        reason: 'tap_to_pay_tip_exceeds_charge',
      });
      return NextResponse.json(
        {
          success: false,
          error: JOB_COMPLETED_CLIENT_ERROR.tipLargerThanCollected,
        },
        { status: 400 }
      );
    }

    tapTipCents = verified.tipCents;
    tapStripeAccountId = tapCtx.ctx.stripeAccountId;
    sessionPaymentForDue = {
      ...sessionPayment,
      amountCents: jobPayCents,
    };
  }

  let amountDue = computeBookingAmountDue({
    servicePriceCents: booking.service_price_cents,
    addonDetails: booking.addon_details,
    jobDetails: booking.job_details,
    sessionFees,
    paidOnlineAmountCents: payments?.paid_online_amount_cents,
    sessionPayment: sessionPaymentForDue,
    discount: {
      discountSource: booking.discount_source,
      discountType: booking.discount_type,
      discountValue:
        typeof booking.discount_value === 'number'
          ? booking.discount_value
          : booking.discount_value != null
            ? Number(booking.discount_value)
            : null,
      discountCents: booking.discount_cents,
    },
    taxCents: payments?.tax_cents,
    taxRateBps: payments?.tax_rate_bps,
  });

  const invoiceAlreadyPaid = await customerInvoiceCoversBooking(
    adminForInvoice,
    business.id,
    booking.id
  );
  if (invoiceAlreadyPaid && amountDue.amountDueCents > 0 && !sessionPayment) {
    amountDue = {
      ...amountDue,
      sessionPayCents: amountDue.sessionPayCents + amountDue.amountDueCents,
      amountDueCents: 0,
    };
  }

  if (amountDue.amountDueCents !== 0) {
    const stillDue = amountDue.amountDueCents > 0;
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 400,
      reason: stillDue
        ? JOB_COMPLETED_CLIENT_ERROR.stillDue
        : 'payment_amount_mismatch',
      amountDueCents: amountDue.amountDueCents,
      adjustedTotalCents: amountDue.adjustedTotalCents,
      sessionPayCents: amountDue.sessionPayCents,
      paidOnlineCents: amountDue.paidOnlineCents,
      serviceCents: amountDue.serviceCents,
      addonCents: amountDue.addonCents,
      discountCents: amountDue.discountCents,
      jobCount: Array.isArray(booking.job_details)
        ? booking.job_details.length
        : 0,
    });
    return NextResponse.json(
      {
        success: false,
        error: stillDue
          ? JOB_COMPLETED_CLIENT_ERROR.stillDue
          : 'Payment amount does not match the amount due.',
      },
      { status: 400 }
    );
  }

  if (isSmsOutboundEnabled()) {
    const rate = await assertOwnerSmsSendRateLimits(request, auth.user.id);
    if (!rate.ok) {
      logJobCompletedStage(trace, 'rejected', {
        httpStatus: 429,
        reason: 'rate_limited',
        retryAfterSec: rate.retryAfterSec,
      });
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }
  }

  const admin = adminForInvoice;
  const persisted = await persistJobCompletedTransaction({
    sessionClient: auth.supabase,
    admin,
    bookingId: booking.id,
    businessId: business.id,
    workHandoffStatus,
    body: parsed.body,
    amountDue,
    tipCents:
      sessionPayment?.method === 'tap_to_pay' ? tapTipCents : offlineTipCents,
    requestId,
  });

  if (!persisted.ok) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: persisted.httpStatus,
      reason: persisted.error,
    });
    return NextResponse.json(
      { success: false, error: persisted.error },
      { status: persisted.httpStatus }
    );
  }

  const tapPaymentIntentId = sessionPayment?.stripePaymentIntentId?.trim();
  if (
    sessionPayment?.method === 'tap_to_pay' &&
    tapStripeAccountId &&
    tapPaymentIntentId
  ) {
    try {
      await storeBookingTapToPayStripeFeeIfReported({
        admin,
        stripeAccountId: tapStripeAccountId,
        paymentIntentId: tapPaymentIntentId,
      });
    } catch (feeError) {
      console.warn('[tap-to-pay] stripe fee not stored yet', feeError);
    }
  }

  if (!invoiceAlreadyPaid) {
    const coverage = await loadBookingPaymentCoverage(admin, booking.id);
    const collected = sessionPayment?.method;
    const method = coverage.settled
      ? coverage.method
      : collected === 'cash' ||
          collected === 'payment_app' ||
          collected === 'other'
        ? collected
        : 'card';
    await markSentInvoicePaidForBooking(admin, business.id, booking.id, method);
  }

  const payload: JobCompletedSuccessResponse = {
    success: true,
    action: JOB_COMPLETED_ACTION,
    ...persisted.response,
  };

  logJobCompletedFinished(trace, {
    duplicate: persisted.response.sms.reason === 'duplicate',
    invoicePublicToken: persisted.response.invoicePublicToken,
    smsSent: persisted.response.sms.sent,
    smsReason: persisted.response.sms.reason,
    emailSent: persisted.response.email.sent,
    emailReason: persisted.response.email.reason,
    workHandoffStatus: persisted.response.workHandoffStatus,
  });

  return NextResponse.json(payload);
}
