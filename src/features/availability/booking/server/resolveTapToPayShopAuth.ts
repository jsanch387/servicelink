/**
 * Auth for booking-scoped Tap to Pay.
 * Shop owner or an active teammate with `bookings.run`.
 * Walk-up merchant routes stay on `resolveTapToPayRouteAuth` (owner only).
 */

import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';

import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import type { DashboardAccessContext } from '@/features/team/types/dashboardAccess';

export type TapToPayShopAuth =
  | {
      ok: true;
      user: { id: string };
      supabase: SupabaseClient<Database>;
      business: { id: string; business_name: string | null };
      isOwner: boolean;
      access: DashboardAccessContext;
    }
  | { ok: false; httpStatus: number; error: string };

export async function resolveTapToPayShopAuth(
  request: NextRequest
): Promise<TapToPayShopAuth> {
  const auth = await getAuthenticatedUser(request);
  if ('error' in auth) {
    return { ok: false, httpStatus: auth.status, error: auth.error };
  }

  const resolved = await requireBusinessPermission(
    auth.supabase,
    'bookings.run'
  );
  if (!resolved.ok) {
    return {
      ok: false,
      httpStatus: resolved.status,
      error: resolved.error,
    };
  }

  const { data: businessData, error: businessError } =
    await // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (auth.supabase as any)
      .from('business_profiles')
      .select('id, business_name')
      .eq('id', resolved.businessId)
      .single();

  const business = businessData as {
    id: string;
    business_name: string | null;
  } | null;

  if (businessError || !business) {
    return {
      ok: false,
      httpStatus: 404,
      error: 'Business profile not found',
    };
  }

  return {
    ok: true,
    user: auth.user,
    supabase: auth.supabase,
    business,
    isOwner: resolved.context.isOwner,
    access: resolved.context,
  };
}
