export function appointmentHubDepositDueCents(input: {
  remainingCents: number;
  paidCents: number;
  depositCents: number;
}): number {
  if (input.depositCents <= 0) return 0;
  return Math.max(
    0,
    Math.min(input.remainingCents, input.depositCents - input.paidCents)
  );
}
