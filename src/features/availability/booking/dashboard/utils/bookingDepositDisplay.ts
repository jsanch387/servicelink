import type { BookingPaymentSummaryDisplay } from '../types';

/** Unpaid online deposit still required on this visit. */
export function bookingDepositDueCents(
  payment: BookingPaymentSummaryDisplay | null | undefined
): number {
  if (!payment) return 0;
  const required = Math.max(0, payment.requiredOnlineAmountCents ?? 0);
  const paid = Math.max(0, payment.paidOnlineAmountCents);
  const remaining = Math.max(0, payment.remainingAmountCents);
  if (required <= 0 || remaining <= 0 || paid >= required) return 0;
  return Math.min(remaining, required - paid);
}

/** Online deposit collected, with a balance still due at the visit. */
export function bookingDepositPaid(
  payment: BookingPaymentSummaryDisplay | null | undefined
): boolean {
  if (!payment) return false;
  return payment.paidOnlineAmountCents > 0 && payment.remainingAmountCents > 0;
}

/** Owner calendar/list label for an unpaid or collected visit deposit. */
export function bookingDepositStatusLabel(
  payment: BookingPaymentSummaryDisplay | null | undefined
): 'Deposit due' | 'Deposit paid' | null {
  if (bookingDepositDueCents(payment) > 0) return 'Deposit due';
  if (bookingDepositPaid(payment)) return 'Deposit paid';
  return null;
}
