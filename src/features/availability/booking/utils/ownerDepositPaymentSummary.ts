import type { AvailabilityBookingPaymentSummary } from '@/features/email/availability-booking-notification/types';

/** Customer email payment block when a hub deposit is still due. */
export function ownerDepositPaymentSummary(input: {
  depositCents: number;
  totalCents: number;
  currency: string;
}): AvailabilityBookingPaymentSummary {
  const currency = /^[a-z]{3}$/.test(input.currency.trim().toLowerCase())
    ? input.currency.trim().toLowerCase()
    : 'usd';
  const fmt = (cents: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(Math.max(0, cents) / 100);
  return {
    title: 'Payment',
    rows: [
      { label: 'Deposit due', value: fmt(input.depositCents) },
      {
        label: 'Due at visit',
        value: fmt(Math.max(0, input.totalCents - input.depositCents)),
      },
    ],
    note: 'Pay the deposit to hold this appointment.',
  };
}
