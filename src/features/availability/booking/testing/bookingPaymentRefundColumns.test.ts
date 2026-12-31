import { describe, expect, it } from 'vitest';
import {
  isMissingBookingPaymentColumnError,
  selectWithOptionalRefundColumns,
} from '../server/bookingPaymentRefundColumns';

describe('booking payment refund columns', () => {
  it('detects a missing refund column', () => {
    expect(
      isMissingBookingPaymentColumnError({
        code: '42703',
        message: 'column booking_payments.deposit_resolution does not exist',
      })
    ).toBe(true);
    expect(isMissingBookingPaymentColumnError(null)).toBe(false);
  });

  it('retries the payment select without refund columns', async () => {
    const seen: string[] = [];
    const result = await selectWithOptionalRefundColumns({
      columns: 'booking_id, payment_status',
      refundColumns: 'deposit_resolution',
      select: async columns => {
        seen.push(columns);
        if (columns.includes('deposit_resolution')) {
          return {
            data: null,
            error: {
              code: '42703',
              message:
                'column booking_payments.deposit_resolution does not exist',
            },
          };
        }
        return {
          data: [{ booking_id: 'b1', payment_status: 'awaiting_payment' }],
          error: null,
        };
      },
    });

    expect(seen).toEqual([
      'booking_id, payment_status, deposit_resolution',
      'booking_id, payment_status',
    ]);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([
      { booking_id: 'b1', payment_status: 'awaiting_payment' },
    ]);
  });
});
