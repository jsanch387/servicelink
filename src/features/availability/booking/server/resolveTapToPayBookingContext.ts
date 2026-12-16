/**
 * Shared booking + Connect preconditions for Tap to Pay endpoints.
 */

import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import type { DashboardAccessContext } from '@/features/team/types/dashboardAccess';
import { actorCanAccessBooking } from '@/features/team/utils/bookingVisibility';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveWorkHandoffStatusForCompletion } from '../workHandoffStatus';
import { rejectJobCompletionLifecycle } from './assertJobCompletionLifecycle';
import { computeBookingAmountDue } from './computeBookingAmountDue';
import type { JobCompletedSessionFeeInput } from './jobCompletedTypes';

export interface TapToPayReject {
  httpStatus: number;
  error: string;
}

export interface TapToPayBookingContext {
  bookingId: string;
  businessId: string;
  workHandoffStatus: ReturnType<typeof resolveWorkHandoffStatusForCompletion>;
  servicePriceCents: number | null;
  addonDetails: unknown;
  jobDetails?: unknown;
  paidOnlineAmountCents: number;
  taxCents: number;
  taxRateBps: number;
  currency: string;
  stripeAccountId: string;
  discount: {
    discountSource?: string | null;
    discountType?: string | null;
    discountValue?: number | null;
    discountCents?: number | null;
  };
}

export type ResolveTapToPayBookingContextResult =
  | { ok: true; ctx: TapToPayBookingContext }
  | { ok: false; reject: TapToPayReject };

interface BookingRow {
  id: string;
  business_id: string;
  assigned_user_id?: string | null;
  status: string | null;
  job_status: string | null;
  work_handoff_status: string | null;
  service_price_cents: number | null;
  addon_details: unknown;
  job_details?: unknown | null;
  discount_source?: string | null;
  discount_type?: string | null;
  discount_value?: number | string | null;
  discount_cents?: number | null;
}

/**
 * Owners collect on any shop booking. Teammates only collect when
 * `actorCanAccessBooking` says the row is visible to them.
 * Omit `access` only for callers that already applied that check.
 */
export function isTapToPayBookingHiddenFromActor(opts: {
  booking: { business_id: string; assigned_user_id?: string | null } | null;
  businessId: string;
  access?: DashboardAccessContext;
}): boolean {
  if (!opts.booking || opts.booking.business_id !== opts.businessId) {
    return true;
  }
  if (!opts.access || opts.access.isOwner) return false;
  return !actorCanAccessBooking(opts.access, opts.booking.assigned_user_id);
}

function lifecycleReject(
  httpStatus: number,
  error: string
): ResolveTapToPayBookingContextResult {
  return { ok: false, reject: { httpStatus, error } };
}

function parseDiscountValue(
  value: number | string | null | undefined
): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export async function resolveTapToPayBookingContext(opts: {
  supabase: SupabaseClient<Database>;
  bookingId: string;
  businessId: string;
  /** When set, non-owners must be able to see this booking. */
  access?: DashboardAccessContext;
}): Promise<ResolveTapToPayBookingContextResult> {
  const { data: bookingData, error: bookingError } =
    await // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (opts.supabase as any)
      .from('bookings')
      .select(
        'id, business_id, assigned_user_id, status, job_status, work_handoff_status, service_price_cents, addon_details, job_details, discount_source, discount_type, discount_value, discount_cents'
      )
      .eq('id', opts.bookingId)
      .maybeSingle();

  if (bookingError) {
    return lifecycleReject(500, 'Could not load booking');
  }

  const booking = bookingData as BookingRow | null;
  if (
    !booking ||
    isTapToPayBookingHiddenFromActor({
      booking,
      businessId: opts.businessId,
      access: opts.access,
    })
  ) {
    return lifecycleReject(404, 'Booking not found');
  }

  const lifecycleRejectReason = rejectJobCompletionLifecycle(booking);
  if (lifecycleRejectReason) {
    return lifecycleReject(
      lifecycleRejectReason.httpStatus,
      lifecycleRejectReason.error
    );
  }

  const handoff = resolveWorkHandoffStatusForCompletion(
    booking.work_handoff_status
  );

  // booking_payments and payment_accounts are owner-only under RLS.
  // The caller has already authorized this business (and this booking, when
  // `access` is set). Scope every admin read to that id.
  const admin = createSupabaseAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: paymentsData } = await (admin as any)
    .from('booking_payments')
    .select('paid_online_amount_cents, currency, tax_cents, tax_rate_bps')
    .eq('booking_id', opts.bookingId)
    .maybeSingle();

  const payments = paymentsData as {
    paid_online_amount_cents?: number | null;
    tax_cents?: number | null;
    tax_rate_bps?: number | null;
    currency?: string | null;
  } | null;

  const { data: accountRow, error: accountError } = await paymentAccountsOf(
    admin
  )
    .select('stripe_account_id, charges_enabled')
    .eq('business_id', opts.businessId)
    .maybeSingle();

  if (accountError) {
    return lifecycleReject(500, 'Could not load payment account.');
  }

  const stripeAccountId = (
    accountRow as { stripe_account_id?: string } | null
  )?.stripe_account_id?.trim();
  const chargesEnabled =
    (accountRow as { charges_enabled?: boolean } | null)?.charges_enabled ===
    true;

  if (!stripeAccountId || !chargesEnabled) {
    return lifecycleReject(422, 'Set up Stripe payments to use Tap to Pay.');
  }

  return {
    ok: true,
    ctx: {
      bookingId: booking.id,
      businessId: opts.businessId,
      workHandoffStatus: handoff,
      servicePriceCents: booking.service_price_cents,
      addonDetails: booking.addon_details,
      jobDetails: booking.job_details,
      paidOnlineAmountCents: payments?.paid_online_amount_cents ?? 0,
      taxCents:
        typeof payments?.tax_cents === 'number' ? payments.tax_cents : 0,
      taxRateBps:
        typeof payments?.tax_rate_bps === 'number' ? payments.tax_rate_bps : 0,
      currency: payments?.currency?.trim()?.toLowerCase() || 'usd',
      stripeAccountId,
      discount: {
        discountSource: booking.discount_source,
        discountType: booking.discount_type,
        discountValue: parseDiscountValue(booking.discount_value),
        discountCents: booking.discount_cents,
      },
    },
  };
}

export function computeTapToPayAmountDue(
  ctx: TapToPayBookingContext,
  sessionFees: JobCompletedSessionFeeInput[]
) {
  return computeBookingAmountDue({
    servicePriceCents: ctx.servicePriceCents,
    addonDetails: ctx.addonDetails,
    jobDetails: ctx.jobDetails,
    sessionFees,
    paidOnlineAmountCents: ctx.paidOnlineAmountCents,
    sessionPayment: undefined,
    discount: ctx.discount,
    taxCents: ctx.taxCents,
    taxRateBps: ctx.taxRateBps,
  });
}
