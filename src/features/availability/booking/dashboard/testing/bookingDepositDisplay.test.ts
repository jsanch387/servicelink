import { describe, expect, it } from 'vitest';

import type { BookingPaymentSummaryDisplay } from '../types';
import {
  bookingDepositDueCents,
  bookingDepositPaid,
  bookingDepositStatusLabel,
} from '../utils/bookingDepositDisplay';

function payment(
  overrides: Partial<BookingPaymentSummaryDisplay>
): BookingPaymentSummaryDisplay {
  return {
    paymentStatus: 'awaiting_payment',
    paymentMethodSelected: 'none',
    currency: 'usd',
    totalAmountCents: 77900,
    paidOnlineAmountCents: 0,
    remainingAmountCents: 77900,
    requiredOnlineAmountCents: 5000,
    ...overrides,
  };
}

describe('bookingDepositDisplay', () => {
  it('returns the unpaid owner deposit amount', () => {
    expect(bookingDepositDueCents(payment({}))).toBe(5000);
    expect(bookingDepositPaid(payment({}))).toBe(false);
    expect(bookingDepositStatusLabel(payment({}))).toBe('Deposit due');
  });

  it('returns zero after the deposit is paid', () => {
    const paid = payment({
      paymentStatus: 'deposit_paid',
      paidOnlineAmountCents: 5000,
      remainingAmountCents: 72900,
    });
    expect(bookingDepositDueCents(paid)).toBe(0);
    expect(bookingDepositPaid(paid)).toBe(true);
    expect(bookingDepositStatusLabel(paid)).toBe('Deposit paid');
  });

  it('ignores pay-in-person visits with no online deposit', () => {
    expect(
      bookingDepositDueCents(
        payment({
          paymentMethodSelected: 'pay_in_person',
          requiredOnlineAmountCents: 0,
        })
      )
    ).toBe(0);
  });
});
