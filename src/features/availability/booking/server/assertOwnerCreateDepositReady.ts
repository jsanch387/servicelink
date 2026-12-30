import { getHasProAccessForPayments } from '@/features/payments/server/getHasProAccessForPayments';
import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import { isStripeConnectReady } from '@/features/payments/utils/isStripeConnectReady';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function assertOwnerCreateDepositReady(
  supabase: SupabaseClient<Database>,
  input: {
    businessId: string;
    paymentsEnabled: boolean;
    depositsEnabled: boolean;
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: business } = await (supabase as any)
    .from('business_profiles')
    .select('profile_id')
    .eq('id', input.businessId)
    .maybeSingle();
  const ownerId = (business as { profile_id?: string | null } | null)
    ?.profile_id;
  const hasProAccess = ownerId
    ? await getHasProAccessForPayments(supabase, ownerId)
    : false;

  if (!hasProAccess) {
    return {
      ok: false,
      error: 'Deposits are available on Pro.',
    };
  }
  if (!input.paymentsEnabled) {
    return {
      ok: false,
      error: 'Turn on card payments before requiring a deposit.',
    };
  }
  if (!input.depositsEnabled) {
    return {
      ok: false,
      error: 'Turn on deposits in Payments before requiring a deposit.',
    };
  }

  const { data: accountRow, error } = await paymentAccountsOf(supabase)
    .select('stripe_account_id, onboarding_status, charges_enabled')
    .eq('business_id', input.businessId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: 'Could not check card payments. Please try again.',
    };
  }

  if (
    !isStripeConnectReady(
      accountRow as {
        onboarding_status?: string | null;
        charges_enabled?: boolean | null;
      } | null
    )
  ) {
    return {
      ok: false,
      error: 'Finish Stripe setup before requiring a deposit.',
    };
  }

  return { ok: true };
}
