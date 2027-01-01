/** Refund tracking columns added for owner cancel after an online deposit. */

export const BOOKING_PAYMENT_REFUND_DISPLAY_COLUMNS =
  'deposit_resolution, refunded_amount_cents, refund_status';

export function isMissingBookingPaymentColumnError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === '42703') return true;
  return /column .* does not exist/i.test(error.message ?? '');
}

export async function selectWithOptionalRefundColumns<T>(args: {
  select: (columns: string) => Promise<{
    data: T;
    error: { code?: string | null; message?: string | null } | null;
  }>;
  columns: string;
  refundColumns: string;
}): Promise<{
  data: T;
  error: { code?: string | null; message?: string | null } | null;
}> {
  const withRefund = await args.select(
    `${args.columns}, ${args.refundColumns}`
  );
  if (!isMissingBookingPaymentColumnError(withRefund.error)) {
    return withRefund;
  }
  return args.select(args.columns);
}
