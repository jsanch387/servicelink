import { listBookingIdsWithPaidCustomerInvoice } from '@/features/invoices/server/syncInvoiceWithBookingPayment';
import {
  customerAlreadyReviewedForBooking,
  loadReviewInviteEligibilityContext,
  willSendReviewInviteOnBookingComplete,
} from '@/features/reviews/server/reviewInviteEligibility';
import type { Database } from '@/libs/supabase/client';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingCloseoutDisplay } from '../dashboard/types';
import { attachPaymentSummaryToDisplay } from '../dashboard/utils/attachPaymentSummaryToDisplay';
import {
  mapBookingRowToDisplay,
  type BookingRow,
} from '../dashboard/utils/mapBookingRowToDisplay';
import {
  BOOKING_PAYMENT_REFUND_DISPLAY_COLUMNS,
  selectWithOptionalRefundColumns,
} from './bookingPaymentRefundColumns';

export async function hydrateBookingRowsForDisplay(
  supabase: SupabaseClient<Database>,
  businessId: string,
  rows: BookingRow[]
): Promise<ReturnType<typeof mapBookingRowToDisplay>[]> {
  const bookingIds = rows.map(row => row.id);
  const reviewInviteEligibilityContext =
    rows.length > 0
      ? await loadReviewInviteEligibilityContext(supabase, businessId, rows)
      : null;
  const paymentByBookingId = new Map<
    string,
    {
      payment_status: string | null;
      payment_method_selected: string | null;
      currency: string | null;
      total_amount_cents: number | null;
      paid_online_amount_cents: number | null;
      remaining_amount_cents: number | null;
      required_online_amount_cents?: number | null;
      tip_cents?: number | null;
      session_payment_amount_cents?: number | null;
      session_fees_total_cents?: number | null;
      session_discounts_total_cents?: number | null;
      deposit_resolution?: string | null;
      refunded_amount_cents?: number | null;
      refund_status?: string | null;
    }
  >();
  const closeoutByBookingId = new Map<string, BookingCloseoutDisplay>();

  const paidInvoiceBookingIds =
    bookingIds.length > 0
      ? await listBookingIdsWithPaidCustomerInvoice(
          createSupabaseAdminClient(),
          businessId,
          bookingIds
        )
      : new Set<string>();

  if (bookingIds.length > 0) {
    // Payment rows are owner-only under RLS. Read them with the service role
    // so the amount due includes sales tax for whoever can see the booking.
    const { data: paymentRows, error: paymentError } =
      await selectWithOptionalRefundColumns({
        columns:
          'booking_id, payment_status, payment_method_selected, currency, total_amount_cents, paid_online_amount_cents, remaining_amount_cents, required_online_amount_cents, tax_cents, tax_rate_bps, tip_cents, session_payment_amount_cents, session_fees_total_cents, session_discounts_total_cents',
        refundColumns: BOOKING_PAYMENT_REFUND_DISPLAY_COLUMNS,
        select: columns =>
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (createSupabaseAdminClient() as any)
            .from('booking_payments')
            .select(columns)
            .in('booking_id', bookingIds),
      });
    if (paymentError) {
      console.error('[bookings] load payment rows failed', paymentError);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: feeRows } = await (createSupabaseAdminClient() as any)
      .from('booking_session_fee_lines')
      .select('booking_id, kind, label, amount_cents, sort_order')
      .in('booking_id', bookingIds);

    const normalized = (paymentRows ?? []) as Array<{
      booking_id: string;
      payment_status: string | null;
      payment_method_selected: string | null;
      currency: string | null;
      total_amount_cents: number | null;
      paid_online_amount_cents: number | null;
      remaining_amount_cents: number | null;
      required_online_amount_cents?: number | null;
      tax_cents?: number | null;
      tax_rate_bps?: number | null;
      tip_cents?: number | null;
      session_payment_amount_cents?: number | null;
      session_fees_total_cents?: number | null;
      session_discounts_total_cents?: number | null;
      deposit_resolution?: string | null;
      refunded_amount_cents?: number | null;
      refund_status?: string | null;
    }>;

    for (const payment of normalized) {
      if (!payment.booking_id) continue;
      paymentByBookingId.set(payment.booking_id, payment);
    }

    const linesByBookingId = new Map<string, BookingCloseoutDisplay['lines']>();
    const feeList = (feeRows ?? []) as Array<{
      booking_id?: string;
      kind?: string | null;
      label?: string | null;
      amount_cents?: number | null;
      sort_order?: number | null;
    }>;
    const orderedFees = [...feeList].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    );
    for (const fee of orderedFees) {
      const bookingId = fee.booking_id;
      const label = fee.label?.trim() ?? '';
      const amountCents = fee.amount_cents;
      if (!bookingId || !label) continue;
      if (
        typeof amountCents !== 'number' ||
        !Number.isInteger(amountCents) ||
        amountCents <= 0
      ) {
        continue;
      }
      const line = {
        kind:
          fee.kind === 'discount' ? ('discount' as const) : ('fee' as const),
        label,
        amountCents,
      };
      const current = linesByBookingId.get(bookingId) ?? [];
      current.push(line);
      linesByBookingId.set(bookingId, current);
    }

    for (const bookingId of bookingIds) {
      const tipCents = paymentByBookingId.get(bookingId)?.tip_cents;
      const lines = linesByBookingId.get(bookingId) ?? [];
      const tip =
        typeof tipCents === 'number' &&
        Number.isInteger(tipCents) &&
        tipCents > 0
          ? tipCents
          : 0;
      if (lines.length === 0 && tip === 0) continue;
      closeoutByBookingId.set(bookingId, { lines, tipCents: tip });
    }
  }

  return rows.map(row => {
    const display = mapBookingRowToDisplay(row);
    const payment = paymentByBookingId.get(row.id);
    const willSendReviewInviteOnComplete = reviewInviteEligibilityContext
      ? willSendReviewInviteOnBookingComplete(
          row,
          reviewInviteEligibilityContext
        )
      : false;
    const customerAlreadyReviewed = reviewInviteEligibilityContext
      ? customerAlreadyReviewedForBooking(row, reviewInviteEligibilityContext)
      : false;
    const withPayment = attachPaymentSummaryToDisplay(
      {
        ...display,
        customerAlreadyReviewed,
        willSendReviewInviteOnComplete,
        closeout: closeoutByBookingId.get(row.id) ?? null,
      },
      row,
      payment
    );
    if (!paidInvoiceBookingIds.has(row.id)) return withPayment;
    if (!withPayment.payment) {
      return {
        ...withPayment,
        payment: {
          paymentStatus: 'paid_full',
          paymentMethodSelected: 'none',
          currency: 'usd',
          totalAmountCents: 0,
          paidOnlineAmountCents: 0,
          remainingAmountCents: 0,
          requiredOnlineAmountCents: 0,
          collectedAtVisitCents: 0,
          taxCents: 0,
          taxRateBps: 0,
        },
      };
    }
    return {
      ...withPayment,
      payment: {
        ...withPayment.payment,
        remainingAmountCents: 0,
      },
    };
  });
}
