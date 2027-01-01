import { depositDueNowCents } from '@/features/availability/booking/utils/publicBookingSalesTax';

/** Stripe card minimum. Owner deposits below this cannot be collected later. */
export const OWNER_CREATE_DEPOSIT_MIN_CENTS = 50;

export type OwnerCreateDepositAmount =
  | { ok: true; required: false }
  | {
      ok: true;
      required: true;
      depositType: 'fixed' | 'percent';
      depositValue: number;
      depositCents: number;
    }
  | { ok: false; error: string };

/**
 * Owner Review deposit. Uses shop amount settings even when public
 * “require deposits” is off. Membership visits never take a deposit.
 */
export function resolveOwnerCreateDepositAmount(input: {
  requireDeposit: boolean;
  membershipCovered: boolean;
  depositType: 'fixed' | 'percent';
  depositValue: number;
  totalCents: number;
}): OwnerCreateDepositAmount {
  if (!input.requireDeposit || input.membershipCovered) {
    return { ok: true, required: false };
  }

  const totalCents = Math.max(0, Math.round(input.totalCents));
  if (totalCents <= 0) {
    return {
      ok: false,
      error: 'This visit has no amount due, so a deposit cannot be required.',
    };
  }

  const depositValue = Math.max(0, Math.round(input.depositValue));
  if (depositValue <= 0) {
    return {
      ok: false,
      error: 'Set a deposit amount in Payments before requiring a deposit.',
    };
  }

  const depositCents = depositDueNowCents({
    depositsEnabled: true,
    depositType: input.depositType,
    depositValue,
    totalCents,
  });

  if (depositCents < OWNER_CREATE_DEPOSIT_MIN_CENTS) {
    return {
      ok: false,
      error: 'The deposit must be at least $0.50.',
    };
  }

  return {
    ok: true,
    required: true,
    depositType: input.depositType,
    depositValue,
    depositCents,
  };
}
