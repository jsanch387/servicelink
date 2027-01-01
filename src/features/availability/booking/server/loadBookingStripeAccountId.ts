import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function loadBookingStripeAccountId(
  admin: SupabaseClient,
  businessId: string
): Promise<string | null> {
  const { data, error } = await paymentAccountsOf(
    admin as SupabaseClient<Database>
  )
    .select('stripe_account_id')
    .eq('business_id', businessId)
    .maybeSingle();

  if (error || !data) return null;
  const stripeAccountId =
    typeof data.stripe_account_id === 'string'
      ? data.stripe_account_id.trim()
      : '';
  return stripeAccountId || null;
}
