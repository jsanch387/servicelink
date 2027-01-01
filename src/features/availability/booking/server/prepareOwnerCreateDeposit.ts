import { assertOwnerCreateDepositReady } from '@/features/availability/booking/server/assertOwnerCreateDepositReady';
import { resolveOwnerCreateDepositAmount } from '@/features/availability/booking/utils/resolveOwnerCreateDeposit';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';

export type PreparedOwnerCreateDeposit = {
  depositType: 'fixed' | 'percent';
  depositValue: number;
  depositCents: number;
};

export async function prepareOwnerCreateDeposit(
  supabase: SupabaseClient<Database>,
  input: {
    ownerManualBooking: boolean;
    requireDeposit: boolean;
    membershipCovered: boolean;
    businessId: string;
    paymentsEnabled: boolean;
    depositsEnabled: boolean;
    depositType: 'fixed' | 'percent';
    depositValue: number;
    totalCents: number;
  }
): Promise<
  | { ok: true; deposit: PreparedOwnerCreateDeposit | null }
  | { ok: false; error: string }
> {
  if (!input.ownerManualBooking || !input.requireDeposit) {
    return { ok: true, deposit: null };
  }

  const amount = resolveOwnerCreateDepositAmount({
    requireDeposit: true,
    membershipCovered: input.membershipCovered,
    depositType: input.depositType,
    depositValue: input.depositValue,
    totalCents: input.totalCents,
  });
  if (!amount.ok) return amount;
  if (!amount.required) return { ok: true, deposit: null };

  const ready = await assertOwnerCreateDepositReady(supabase, {
    businessId: input.businessId,
    paymentsEnabled: input.paymentsEnabled,
    depositsEnabled: input.depositsEnabled,
  });
  if (!ready.ok) return ready;

  return {
    ok: true,
    deposit: {
      depositType: amount.depositType,
      depositValue: amount.depositValue,
      depositCents: amount.depositCents,
    },
  };
}
