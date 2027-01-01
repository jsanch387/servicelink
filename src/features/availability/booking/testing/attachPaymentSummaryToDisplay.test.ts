import { attachPaymentSummaryToDisplay } from '@/features/availability/booking/dashboard/utils/attachPaymentSummaryToDisplay';
import type { BookingRow } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import type { AvailabilityBookingDisplay } from '@/features/availability/booking/dashboard/types';
import { describe, expect, it } from 'vitest';

const row = {
  service_price_cents: 15000,
  addon_details: [],
  job_details: null,
} as BookingRow;

const display = { id: 'booking-1' } as AvailabilityBookingDisplay;

describe('attachPaymentSummaryToDisplay', () => {
  it('keeps the full balance due before anything is collected at the door', () => {
    const result = attachPaymentSummaryToDisplay(display, row, {
      payment_status: 'awaiting_payment',
      payment_method_selected: 'pay_in_person',
      currency: 'usd',
      total_amount_cents: 15000,
      paid_online_amount_cents: 0,
      remaining_amount_cents: 15000,
    });

    expect(result.payment?.remainingAmountCents).toBe(15000);
    expect(result.payment?.collectedAtVisitCents).toBe(0);
  });

  it('keeps the requested online deposit on the payment summary', () => {
    const result = attachPaymentSummaryToDisplay(display, row, {
      payment_status: 'awaiting_payment',
      payment_method_selected: 'none',
      currency: 'usd',
      total_amount_cents: 15000,
      paid_online_amount_cents: 0,
      remaining_amount_cents: 15000,
      required_online_amount_cents: 5000,
    });

    expect(result.payment?.requiredOnlineAmountCents).toBe(5000);
  });

  it('clears the balance after a door payment, discount, and tip', () => {
    const result = attachPaymentSummaryToDisplay(display, row, {
      payment_status: 'paid_full',
      payment_method_selected: 'pay_in_person',
      currency: 'usd',
      total_amount_cents: 15000,
      paid_online_amount_cents: 0,
      remaining_amount_cents: 0,
      session_payment_amount_cents: 14500,
      tip_cents: 500,
      session_discounts_total_cents: 1000,
      session_fees_total_cents: 0,
    });

    expect(result.payment?.remainingAmountCents).toBe(0);
    expect(result.payment?.collectedAtVisitCents).toBe(14500);
  });
});
