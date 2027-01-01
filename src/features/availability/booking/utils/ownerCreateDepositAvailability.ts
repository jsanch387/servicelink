export type OwnerCreateDepositLockReason =
  | 'pro'
  | 'payments'
  | 'deposits'
  | 'amount';

export function ownerCreateDepositLockReason(input: {
  hasProAccess: boolean;
  paymentsEnabled: boolean;
  stripeReady: boolean;
  depositsEnabled: boolean;
  depositValue: number;
}): OwnerCreateDepositLockReason | null {
  if (!input.hasProAccess) return 'pro';
  if (!input.paymentsEnabled || !input.stripeReady) return 'payments';
  if (!input.depositsEnabled) return 'deposits';
  if (!(input.depositValue > 0)) return 'amount';
  return null;
}

export function ownerCreateDepositLockMessage(
  reason: OwnerCreateDepositLockReason
): string {
  if (reason === 'pro') {
    return 'Deposits are on Pro.';
  }
  if (reason === 'payments') {
    return 'Turn on card payments.';
  }
  if (reason === 'deposits') {
    return 'Turn on deposits.';
  }
  return 'Set a deposit amount.';
}
