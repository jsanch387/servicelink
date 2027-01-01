/**
 * Phase 1 persistence for `job_completed` — writes fee lines, payment summary,
 * booking completion, and invoice row before customer notification.
 */

import type { BookingRow } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import { resolveReviewRequestForBusiness } from '@/features/reviews/server/resolveReviewRequestForBusiness';
import { applyMaintenanceVisitCompletedFromBooking } from '@/features/maintenance/server/applyMaintenanceVisitCompletedFromBooking';
import { recordPromoCodeRedemptionForCompletedBooking } from '@/features/marketing/server/recordPromoCodeRedemptionForCompletedBooking';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildInvoiceSnapshot,
  type BookingInvoiceSnapshot,
} from './buildInvoiceSnapshot';
import {
  computeBookingRemainingAmountCents,
  type BookingAmountDueResult,
} from './computeBookingAmountDue';
import { generateInvoicePublicToken } from './generateInvoicePublicToken';
import { salesTaxEmailLine } from '@/features/availability/booking/utils/publicBookingSalesTax';
import { generateInvoiceShortCode } from './generateInvoiceShortCode';
import type {
  JobCompletedRequestBody,
  JobCompletedSuccessResponse,
} from './jobCompletedTypes';
import {
  buildJobCompletedTrace,
  logJobCompletedStage,
} from './jobCompletedRouteLog';
import { sendJobCompletedCustomerNotification } from './sendJobCompletedCustomerNotification';
import { loadBusinessProfileForInvoice } from './loadBusinessProfileForInvoice';
import { markTapToPayIntentJobCompleted } from './verifyTapToPayPaymentIntent';
import type { WorkHandoffStatus } from '../workHandoffStatus';
import { actualDurationFieldsForComplete } from './bookingActualDuration';

const SESSION_FEE_SOURCE = 'owner_complete_screen';
const SHORT_CODE_INSERT_ATTEMPTS = 5;

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code: unknown }).code) : '';
  return code === '23505';
}

interface BookingPaymentsRow {
  id?: string;
  currency?: string | null;
  paid_online_amount_cents?: number | null;
  payment_method_selected?: string | null;
}

export interface PersistJobCompletedInput {
  sessionClient: SupabaseClient<Database>;
  admin: SupabaseClient<Database>;
  bookingId: string;
  businessId: string;
  workHandoffStatus: WorkHandoffStatus;
  body: JobCompletedRequestBody;
  amountDue: BookingAmountDueResult;
  /**
   * Customer tip included in the captured session payment.
   * Tap to Pay uses the verified PaymentIntent tip. Cash, payment app, and
   * other use the request tip. The amount-due result stays the job balance.
   * Callers set this value; a retry must not add it on top of a stored tip.
   */
  tipCents?: number;
  requestId: string;
}

export type PersistJobCompletedResult =
  | {
      ok: true;
      response: Pick<
        JobCompletedSuccessResponse,
        | 'jobStatus'
        | 'bookingStatus'
        | 'workHandoffStatus'
        | 'invoicePublicToken'
        | 'sms'
        | 'email'
      >;
    }
  | { ok: false; error: string; httpStatus: number };

async function loadExistingInvoiceToken(
  admin: SupabaseClient<Database>,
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

async function loadBookingForPersist(
  sessionClient: SupabaseClient<Database>,
  bookingId: string
): Promise<BookingRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (sessionClient as any)
    .from('bookings')
    .select('*')
    .eq('id', bookingId)
    .maybeSingle();

  if (error || !data) return null;
  return data as BookingRow;
}

async function loadBookingPayments(
  admin: SupabaseClient<Database>,
  bookingId: string
): Promise<BookingPaymentsRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any)
    .from('booking_payments')
    .select('id, currency, paid_online_amount_cents, payment_method_selected')
    .eq('booking_id', bookingId)
    .maybeSingle();

  return (data as BookingPaymentsRow | null) ?? null;
}

async function replaceSessionFeeLines(
  admin: SupabaseClient<Database>,
  bookingId: string,
  businessId: string,
  sessionFees: JobCompletedRequestBody['sessionFees']
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('booking_session_fee_lines')
    .delete()
    .eq('booking_id', bookingId);

  if (!sessionFees?.length) return;

  // The tip is not a fee. Only lines the phone sent in sessionFees are stored.
  const rows = sessionFees.map((fee, index) => ({
    booking_id: bookingId,
    business_id: businessId,
    kind: fee.kind === 'discount' ? 'discount' : 'fee',
    label: fee.label,
    amount_cents: fee.amountCents,
    source: SESSION_FEE_SOURCE,
    sort_order: index,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from('booking_session_fee_lines')
    .insert(rows);

  if (error) throw error;
}

async function upsertBookingPaymentsForCompletion(
  admin: SupabaseClient<Database>,
  args: {
    bookingId: string;
    businessId: string;
    amountDue: BookingAmountDueResult;
    sessionPayment: JobCompletedRequestBody['sessionPayment'];
    existing: BookingPaymentsRow | null;
    tipCents: number;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const sessionFeesTotal = args.amountDue.sessionFeeCents;
  const sessionDiscountsTotal = args.amountDue.sessionDiscountCents ?? 0;
  const totalAmountCents = args.amountDue.adjustedTotalCents;
  const paidOnline = args.amountDue.paidOnlineCents;
  const sessionPay = args.amountDue.sessionPayCents;
  const remainingAmountCents = computeBookingRemainingAmountCents({
    totalAmountCents,
    paidOnlineCents: paidOnline,
    sessionDiscountCents: sessionDiscountsTotal,
    sessionPayCents: sessionPay,
  });

  const patch: Record<string, unknown> = {
    session_fees_total_cents: sessionFeesTotal,
    session_discounts_total_cents: sessionDiscountsTotal,
    total_amount_cents: totalAmountCents,
    remaining_amount_cents: remainingAmountCents,
    payment_status: 'paid_full',
    updated_at: now,
  };

  if (args.sessionPayment) {
    patch.session_payment_method = args.sessionPayment.method;
    patch.session_payment_amount_cents = args.sessionPayment.amountCents;
    patch.session_payment_recorded_at = now;
    patch.tip_cents = args.tipCents;
    if (args.sessionPayment.stripePaymentIntentId) {
      patch.session_payment_stripe_payment_intent_id =
        args.sessionPayment.stripePaymentIntentId;
    }
    if (args.sessionPayment.method === 'tap_to_pay') {
      patch.provider = 'stripe';
    }
  }

  if (args.existing?.id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (admin as any)
      .from('booking_payments')
      .update(patch)
      .eq('id', args.existing.id);

    if (error) throw error;
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any).from('booking_payments').insert({
    booking_id: args.bookingId,
    business_id: args.businessId,
    provider: args.sessionPayment?.method === 'tap_to_pay' ? 'stripe' : 'none',
    payment_method_selected: args.sessionPayment
      ? 'pay_in_person'
      : args.existing?.payment_method_selected?.trim() || 'none',
    currency: args.existing?.currency?.trim()?.toLowerCase() || 'usd',
    required_online_amount_cents: 0,
    paid_online_amount_cents: paidOnline,
    deposit_type: null,
    deposit_value: null,
    last_checkout_session_id: null,
    paid_at: paidOnline > 0 ? now : null,
    ...patch,
  });

  if (error) throw error;
}

async function markBookingCompleted(
  sessionClient: SupabaseClient<Database>,
  bookingId: string
): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: prior, error: priorError } = await (sessionClient as any)
    .from('bookings')
    .select('job_started_at, job_finished_at, actual_duration_seconds')
    .eq('id', bookingId)
    .eq('status', 'confirmed')
    .neq('job_status', 'completed')
    .maybeSingle();

  if (priorError) throw priorError;

  const patch: Record<string, unknown> = {
    job_status: 'completed',
    status: 'completed',
    ...actualDurationFieldsForComplete(
      prior as {
        job_started_at?: string | null;
        job_finished_at?: string | null;
        actual_duration_seconds?: number | null;
      } | null
    ),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (sessionClient as any)
    .from('bookings')
    .update(patch)
    .eq('id', bookingId)
    .eq('status', 'confirmed')
    .neq('job_status', 'completed')
    .select('id')
    .maybeSingle();

  if (error) throw error;
  return Boolean(data?.id);
}

async function insertBookingInvoice(
  admin: SupabaseClient<Database>,
  args: {
    bookingId: string;
    businessId: string;
    publicToken: string;
    snapshot: BookingInvoiceSnapshot;
    amountDue: BookingAmountDueResult;
  }
): Promise<{ shortCode: string }> {
  const paidCents =
    args.amountDue.paidOnlineCents + args.amountDue.sessionPayCents;

  let lastError: unknown = null;
  for (let attempt = 0; attempt < SHORT_CODE_INSERT_ATTEMPTS; attempt++) {
    const shortCode = generateInvoiceShortCode();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (admin as any).from('booking_invoices').insert({
      booking_id: args.bookingId,
      business_id: args.businessId,
      public_token: args.publicToken,
      short_code: shortCode,
      snapshot_json: args.snapshot,
      subtotal_cents: args.amountDue.subtotalCents,
      total_cents: args.amountDue.adjustedTotalCents,
      paid_cents: paidCents,
      status: 'paid',
    });

    if (!error) {
      return { shortCode };
    }

    lastError = error;
    // Retry only short_code collisions; other unique conflicts (booking_id) bubble.
    const msg =
      typeof error === 'object' &&
      error !== null &&
      'message' in error &&
      typeof (error as { message: unknown }).message === 'string'
        ? (error as { message: string }).message
        : '';
    const looksLikeShortCodeClash =
      isUniqueViolation(error) &&
      (msg.includes('short_code') ||
        msg.includes('booking_invoices_short_code'));
    if (!looksLikeShortCodeClash) {
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Could not allocate invoice short_code');
}

export async function persistJobCompletedTransaction(
  input: PersistJobCompletedInput
): Promise<PersistJobCompletedResult> {
  const {
    sessionClient,
    admin,
    bookingId,
    businessId,
    workHandoffStatus,
    body,
    amountDue,
  } = input;

  const trace = buildJobCompletedTrace({
    requestId: input.requestId,
    bookingId,
    businessId,
  });

  const existingToken = await loadExistingInvoiceToken(admin, bookingId);
  // A replay must not replace fee lines or zero the payment-time discounts.
  if (existingToken) {
    return {
      ok: true,
      response: {
        jobStatus: 'completed',
        bookingStatus: 'completed',
        workHandoffStatus,
        invoicePublicToken: existingToken,
        sms: { sent: false, messageId: null, reason: 'duplicate' },
        email: { sent: false, messageId: null, reason: null },
      },
    };
  }

  const booking = await loadBookingForPersist(sessionClient, bookingId);
  if (!booking) {
    return { ok: false, error: 'Booking not found', httpStatus: 404 };
  }

  const [business, payments] = await Promise.all([
    loadBusinessProfileForInvoice(admin, businessId),
    loadBookingPayments(admin, bookingId),
  ]);

  const reviewRequest = await resolveReviewRequestForBusiness(admin, {
    businessId,
    customerId: booking.customer_id,
    bookingId: booking.id,
  });
  if (!reviewRequest.ok) {
    console.warn('[job_completed] review request failed', {
      bookingId,
      error: reviewRequest.error,
    });
  } else if (reviewRequest.skipped) {
    console.info('[job_completed] review request skipped', {
      bookingId,
      reason: reviewRequest.reason,
      destination: reviewRequest.destination,
    });
  } else {
    console.info('[job_completed] review request resolved', {
      bookingId,
      kind: reviewRequest.kind,
      destination: reviewRequest.destination,
    });
  }

  const includeReviewHint =
    reviewRequest.ok && !reviewRequest.skipped && Boolean(reviewRequest.url);

  const reviewUrl =
    reviewRequest.ok && !reviewRequest.skipped ? reviewRequest.url : null;

  const receiptTipCents = input.tipCents ?? 0;

  const snapshot = buildInvoiceSnapshot({
    business: {
      id: businessId,
      name: business.name,
      businessSlug: business.businessSlug,
      businessLink: business.businessLink,
    },
    booking,
    sessionFees: body.sessionFees ?? [],
    amountDue,
    sessionPaymentMethod: body.sessionPayment?.method,
    tipCents: receiptTipCents,
    reviewUrl,
    coveredByMembership:
      (payments?.payment_method_selected ?? '').trim() === 'membership',
  });

  const publicToken = generateInvoicePublicToken();
  let shortCode: string | null = null;

  try {
    await replaceSessionFeeLines(
      admin,
      bookingId,
      businessId,
      body.sessionFees ?? []
    );

    await upsertBookingPaymentsForCompletion(admin, {
      bookingId,
      businessId,
      amountDue,
      sessionPayment: body.sessionPayment,
      existing: payments,
      tipCents: receiptTipCents,
    });
    if (
      body.sessionPayment?.method === 'tap_to_pay' &&
      body.sessionPayment.stripePaymentIntentId
    ) {
      await markTapToPayIntentJobCompleted({
        paymentIntentId: body.sessionPayment.stripePaymentIntentId,
      });
    }

    const inserted = await insertBookingInvoice(admin, {
      bookingId,
      businessId,
      publicToken,
      snapshot,
      amountDue,
    });
    shortCode = inserted.shortCode;

    const transitioned = await markBookingCompleted(admin, bookingId);
    if (!transitioned) {
      const tokenAfterRace = await loadExistingInvoiceToken(admin, bookingId);
      if (tokenAfterRace) {
        return {
          ok: true,
          response: {
            jobStatus: 'completed',
            bookingStatus: 'completed',
            workHandoffStatus,
            invoicePublicToken: tokenAfterRace,
            sms: { sent: false, messageId: null, reason: 'duplicate' },
            email: { sent: false, messageId: null, reason: null },
          },
        };
      }
      return {
        ok: false,
        error: 'This appointment was already updated.',
        httpStatus: 409,
      };
    }
  } catch (err) {
    logJobCompletedStage(trace, 'rejected', {
      httpStatus: 500,
      reason: 'persist_failed',
      error: err instanceof Error ? err.message : String(err),
    });
    console.error('[job_completed] persist failed', {
      bookingId,
      requestId: input.requestId,
      err:
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : String(err),
      details:
        typeof err === 'object' && err !== null && 'details' in err
          ? (err as { details: unknown }).details
          : undefined,
    });
    return {
      ok: false,
      error: 'Could not complete booking checkout.',
      httpStatus: 500,
    };
  }

  try {
    await recordPromoCodeRedemptionForCompletedBooking(admin, booking);
  } catch (sideErr) {
    console.error('[job_completed] promo redemption side effect', sideErr);
  }

  try {
    await applyMaintenanceVisitCompletedFromBooking(admin, {
      id: booking.id,
      business_id: booking.business_id,
      customer_id: booking.customer_id,
    });
  } catch (sideErr) {
    console.error('[job_completed] maintenance side effect', sideErr);
  }

  const discountLine = snapshot.lines.find(line => line.kind === 'discount');
  const notification = await sendJobCompletedCustomerNotification({
    admin,
    businessId,
    bookingId: booking.id,
    visitId:
      typeof booking.visit_id === 'string' && booking.visit_id.trim()
        ? booking.visit_id.trim()
        : booking.id,
    customerId: booking.customer_id,
    customerPhone: booking.customer_phone,
    customerEmail: booking.customer_email,
    customerName: booking.customer_name,
    businessName: business.name,
    invoicePublicToken: publicToken,
    invoiceShortCode: shortCode,
    includeReviewHint,
    serviceName: snapshot.booking.serviceName,
    scheduledDate: snapshot.booking.scheduledDate,
    startTime: snapshot.booking.startTime,
    totalCents: snapshot.totals.totalCents,
    subtotalCents: snapshot.totals.subtotalCents,
    tipCents: snapshot.totals.tipCents,
    discount:
      discountLine != null &&
      typeof snapshot.totals.discountCents === 'number' &&
      snapshot.totals.discountCents > 0
        ? {
            label: discountLine.label,
            discountCents: snapshot.totals.discountCents,
          }
        : null,
    salesTax: salesTaxEmailLine(
      snapshot.totals.taxRateBps ?? 0,
      snapshot.totals.taxCents ?? 0
    ),
    reviewUrl: snapshot.reviewUrl,
    coveredByMembership: snapshot.coveredByMembership === true,
    jobs: snapshot.jobs?.map(job => ({
      serviceName: job.serviceName,
      servicePriceOptionLabel: job.servicePriceOptionLabel,
      servicePriceCents: job.servicePriceCents,
      selectedAddOns: job.addOns,
      durationMinutes: job.durationMinutes > 0 ? job.durationMinutes : null,
      customerVehicleYear: job.vehicleYear || undefined,
      customerVehicleMake: job.vehicleMake || undefined,
      customerVehicleModel: job.vehicleModel || undefined,
    })),
    requestId: input.requestId,
  });

  return {
    ok: true,
    response: {
      jobStatus: 'completed',
      bookingStatus: 'completed',
      workHandoffStatus,
      invoicePublicToken: publicToken,
      sms: notification.sms,
      email: notification.email,
    },
  };
}
