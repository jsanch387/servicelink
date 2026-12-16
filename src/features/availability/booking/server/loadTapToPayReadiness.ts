/**
 * Shop Tap to Pay readiness for the signed-in owner or an active teammate.
 * Reads `payment_accounts` with the admin client. Call only after `bookings.run`.
 */

import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import { isStripeConnectReady } from '@/features/payments/utils/isStripeConnectReady';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';

export interface TapToPayReadiness {
  ready: boolean;
  stripeAccountId: string | null;
  terminalLocationId: string | null;
  merchantDisplayName: string;
}

export type LoadTapToPayReadinessResult =
  | { ok: true; body: TapToPayReadiness }
  | { ok: false; httpStatus: number; error: string };

function trimmedOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

export async function loadTapToPayReadiness(opts: {
  businessId: string;
  merchantDisplayName: string;
}): Promise<LoadTapToPayReadinessResult> {
  const merchantDisplayName = opts.merchantDisplayName.trim() || 'Business';

  const { data, error } = await paymentAccountsOf(createSupabaseAdminClient())
    .select(
      'stripe_account_id, stripe_terminal_location_id, onboarding_status, charges_enabled'
    )
    .eq('business_id', opts.businessId)
    .maybeSingle();

  if (error) {
    console.error('[tap-to-pay:readiness] load payment_accounts failed', error);
    return {
      ok: false,
      httpStatus: 500,
      error: 'Could not load payment account.',
    };
  }

  const row = data as {
    stripe_account_id?: string | null;
    stripe_terminal_location_id?: string | null;
    onboarding_status?: string | null;
    charges_enabled?: boolean | null;
  } | null;

  return {
    ok: true,
    body: {
      ready: isStripeConnectReady(row),
      stripeAccountId: trimmedOrNull(row?.stripe_account_id),
      terminalLocationId: trimmedOrNull(row?.stripe_terminal_location_id),
      merchantDisplayName,
    },
  };
}
