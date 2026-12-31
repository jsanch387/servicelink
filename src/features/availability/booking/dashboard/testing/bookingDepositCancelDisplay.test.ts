import { describe, expect, it } from 'vitest';
import type { BookingPaymentSummaryDisplay } from '../types';
import {
  bookingDepositCancelLabel,
  bookingPaidOnlineCancelCents,
} from '../utils/bookingDepositCancelDisplay';

function payment(
  overrides: Partial<BookingPaymentSummaryDisplay>
): BookingPaymentSummaryDisplay {
  return {
    paymentStatus: 'deposit_paid',
    paymentMethodSelected: 'pay_now',
    currency: 'usd',
    totalAmountCents: 77900,
    paidOnlineAmountCents: 5000,
    remainingAmountCents: 72900,
    ...overrides,
  };
}

describe('bookingDepositCancelDisplay', () => {
  it('only treats a collected online amount as refundable', () => {
    expect(
      bookingPaidOnlineCancelCents(payment({ paidOnlineAmountCents: 0 }))
    ).toBe(0);
    expect(bookingPaidOnlineCancelCents(payment({}))).toBe(5000);
  });

  it('labels refunded, pending, failed, and kept deposits', () => {
    expect(
      bookingDepositCancelLabel(
        payment({ depositResolution: 'refunded', refundStatus: 'succeeded' })
      )
    ).toBe('Refunded');
    expect(
      bookingDepositCancelLabel(
        payment({ depositResolution: 'refunded', refundStatus: 'pending' })
      )
    ).toBe('Refund pending');
    expect(
      bookingDepositCancelLabel(
        payment({ depositResolution: 'refunded', refundStatus: 'failed' })
      )
    ).toBe('Refund failed');
    expect(
      bookingDepositCancelLabel(payment({ depositResolution: 'kept' }))
    ).toBe('Kept');
  });
});
