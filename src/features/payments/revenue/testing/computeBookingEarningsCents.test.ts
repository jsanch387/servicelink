import { describe, expect, it } from 'vitest';
import { computeBookingEarningsCents } from '../computeBookingEarningsCents';

describe('computeBookingEarningsCents', () => {
  it('counts a completed job at full price when the payment row is empty', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-08-26',
      subtotal_cents: 15000,
      discount_cents: 0,
      booking_payments: {
        total_amount_cents: null,
        session_payment_amount_cents: 0,
        paid_online_amount_cents: 0,
        session_fees_total_cents: 0,
      },
    });
    expect(result).toEqual({
      collectedCents: 15000,
      potentialCents: 15000,
      taxCollectedCents: 0,
      tipCollectedCents: 0,
      scheduledYmd: '2026-08-26',
    });
  });

  it('skips jobs that are not completed', () => {
    expect(
      computeBookingEarningsCents({
        status: 'confirmed',
        scheduled_date: '2026-08-26',
        subtotal_cents: 15000,
      })
    ).toBeNull();
  });

  it('keeps sales tax out of earnings and reports it beside the job', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-10-27',
      subtotal_cents: 8500,
      booking_payments: {
        total_amount_cents: 8691,
        paid_online_amount_cents: 8691,
        tax_cents: 191,
      },
    });
    expect(result).toEqual({
      collectedCents: 8500,
      potentialCents: 8500,
      taxCollectedCents: 191,
      tipCollectedCents: 0,
      scheduledYmd: '2026-10-27',
    });
  });

  it('keeps a Tap to Pay tip out of job earnings', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 10000,
      booking_payments: {
        total_amount_cents: 10000,
        paid_online_amount_cents: 0,
        session_payment_amount_cents: 12000,
        tip_cents: 2000,
        session_fees_total_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(10000);
    expect(result?.tipCollectedCents).toBe(2000);
  });

  it('subtracts a discount taken at the door and keeps the tip beside the job', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 15000,
      booking_payments: {
        total_amount_cents: 15000,
        paid_online_amount_cents: 0,
        session_payment_amount_cents: 14500,
        session_discounts_total_cents: 1000,
        tip_cents: 500,
        session_fees_total_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(14000);
    expect(result?.tipCollectedCents).toBe(500);
  });

  it('subtracts a door discount once when tax and a fee are both present', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 10000,
      booking_payments: {
        total_amount_cents: 12800,
        paid_online_amount_cents: 0,
        session_fees_total_cents: 2000,
        session_discounts_total_cents: 500,
        session_payment_amount_cents: 12300,
        tax_cents: 800,
        tip_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(11500);
    expect(result?.taxCollectedCents).toBe(800);
  });

  it('subtracts a door discount once when tax and a sale are both present', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 10000,
      discount_cents: 1000,
      booking_payments: {
        total_amount_cents: 9720,
        paid_online_amount_cents: 0,
        session_fees_total_cents: 0,
        session_discounts_total_cents: 500,
        session_payment_amount_cents: 9220,
        tax_cents: 720,
        tip_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(8500);
    expect(result?.taxCollectedCents).toBe(720);
  });

  it('subtracts a large door discount from the pre-tax job when a fee is taxed', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 10000,
      booking_payments: {
        total_amount_cents: 12800,
        paid_online_amount_cents: 0,
        session_fees_total_cents: 2000,
        session_discounts_total_cents: 3000,
        session_payment_amount_cents: 9800,
        tax_cents: 800,
        tip_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(9000);
    expect(result?.taxCollectedCents).toBe(800);
  });

  it('keeps a fee in the job total and still subtracts the door discount', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-11-05',
      subtotal_cents: 15000,
      booking_payments: {
        total_amount_cents: 17000,
        paid_online_amount_cents: 0,
        session_fees_total_cents: 2000,
        session_discounts_total_cents: 1000,
        session_payment_amount_cents: 16000,
        tip_cents: 0,
      },
    });
    expect(result?.collectedCents).toBe(16000);
  });

  it('uses the scheduled calendar day, not payment time', () => {
    const result = computeBookingEarningsCents({
      status: 'completed',
      scheduled_date: '2026-08-26T00:00:00.000Z',
      subtotal_cents: 20000,
    });
    expect(result?.scheduledYmd).toBe('2026-08-26');
  });
});
