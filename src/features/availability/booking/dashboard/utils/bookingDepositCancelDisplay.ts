import type { BookingPaymentSummaryDisplay } from '../types';

export type BookingDepositResolution = 'refunded' | 'kept';
export type BookingRefundStatus = 'pending' | 'succeeded' | 'failed';

export function bookingPaidOnlineCancelCents(
  payment: BookingPaymentSummaryDisplay | null | undefined
): number {
  if (!payment) return 0;
  return Math.max(0, payment.paidOnlineAmountCents);
}

export function bookingDepositCancelLabel(
  payment: BookingPaymentSummaryDisplay | null | undefined
): 'Refunded' | 'Refund pending' | 'Refund failed' | 'Kept' | null {
  if (!payment) return null;
  if (payment.depositResolution === 'kept') return 'Kept';
  if (payment.depositResolution !== 'refunded') return null;
  if (payment.refundStatus === 'failed') return 'Refund failed';
  if (payment.refundStatus === 'pending') return 'Refund pending';
  return 'Refunded';
}

export function bookingDepositCancelAmountCents(
  payment: BookingPaymentSummaryDisplay | null | undefined
): number {
  if (!payment) return 0;
  if (payment.depositResolution === 'refunded') {
    return Math.max(
      0,
      payment.refundedAmountCents ?? payment.paidOnlineAmountCents
    );
  }
  if (payment.depositResolution === 'kept') {
    return Math.max(0, payment.paidOnlineAmountCents);
  }
  return 0;
}
