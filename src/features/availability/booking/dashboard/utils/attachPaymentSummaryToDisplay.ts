/**
 * Attach payment summary (amount-due math) onto a mapped booking display.
 * Shared by list + single-booking PATCH responses so payment doesn't disappear.
 */

import type { JobCompletedSessionFeeInput } from '../../server/jobCompletedTypes';
import type { AvailabilityBookingDisplay } from '../types';
import type { BookingRow } from './mapBookingRowToDisplay';
import { computeBookingAmountDue } from '../../server/computeBookingAmountDue';

export interface BookingPaymentRowInput {
  payment_status: string | null;
  payment_method_selected: string | null;
  currency: string | null;
  total_amount_cents: number | null;
  paid_online_amount_cents: number | null;
  remaining_amount_cents: number | null;
  required_online_amount_cents?: number | null;
  tax_cents?: number | null;
  tax_rate_bps?: number | null;
  /** Door amount, tip included. */
  session_payment_amount_cents?: number | null;
  tip_cents?: number | null;
  session_fees_total_cents?: number | null;
  session_discounts_total_cents?: number | null;
  deposit_resolution?: string | null;
  refunded_amount_cents?: number | null;
  refund_status?: string | null;
}

function wholeCents(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export function attachPaymentSummaryToDisplay(
  display: AvailabilityBookingDisplay,
  row: BookingRow,
  payment: BookingPaymentRowInput | null | undefined
): AvailabilityBookingDisplay {
  if (!payment) return display;

  const tipCents = wholeCents(payment.tip_cents);
  const collectedAtVisitCents = wholeCents(
    payment.session_payment_amount_cents
  );
  const visitPortionCents = Math.max(0, collectedAtVisitCents - tipCents);
  const sessionFees: JobCompletedSessionFeeInput[] = [];
  const feeCents = wholeCents(payment.session_fees_total_cents);
  const sessionDiscountCents = wholeCents(
    payment.session_discounts_total_cents
  );
  if (feeCents > 0) {
    sessionFees.push({ kind: 'fee', label: 'Fee', amountCents: feeCents });
  }
  if (sessionDiscountCents > 0) {
    sessionFees.push({
      kind: 'discount',
      label: 'Discount',
      amountCents: sessionDiscountCents,
    });
  }

  const amountDue = computeBookingAmountDue({
    servicePriceCents: row.service_price_cents,
    addonDetails: row.addon_details,
    jobDetails: row.job_details,
    sessionFees,
    paidOnlineAmountCents: payment.paid_online_amount_cents,
    sessionPayment:
      visitPortionCents > 0
        ? { method: 'cash', amountCents: visitPortionCents }
        : undefined,
    discount: {
      discountSource: row.discount_source,
      discountType: row.discount_type,
      discountValue:
        typeof row.discount_value === 'number'
          ? row.discount_value
          : row.discount_value != null
            ? Number(row.discount_value)
            : null,
      discountCents: row.discount_cents,
    },
    taxCents: payment.tax_cents,
    taxRateBps: payment.tax_rate_bps,
  });

  return {
    ...display,
    payment: {
      paymentStatus: payment.payment_status ?? 'not_required',
      paymentMethodSelected: String(payment.payment_method_selected ?? 'none'),
      currency: (payment.currency ?? 'usd').toLowerCase(),
      totalAmountCents: amountDue.adjustedTotalCents,
      paidOnlineAmountCents: amountDue.paidOnlineCents,
      remainingAmountCents: Math.max(0, amountDue.amountDueCents),
      requiredOnlineAmountCents: wholeCents(
        payment.required_online_amount_cents
      ),
      collectedAtVisitCents,
      taxCents: amountDue.taxCents,
      taxRateBps: amountDue.taxRateBps,
      depositResolution:
        payment.deposit_resolution === 'refunded' ||
        payment.deposit_resolution === 'kept'
          ? payment.deposit_resolution
          : null,
      refundedAmountCents: wholeCents(payment.refunded_amount_cents),
      refundStatus:
        payment.refund_status === 'pending' ||
        payment.refund_status === 'succeeded' ||
        payment.refund_status === 'failed'
          ? payment.refund_status
          : null,
    },
  };
}
