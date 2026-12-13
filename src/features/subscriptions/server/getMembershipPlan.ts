import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import { countActivePlanSubscribers } from './countActivePlanSubscribers';
import { mapMembershipPlanToOwner } from './mapMembershipPlanRow';
import {
  loadMembershipShopTax,
  withMembershipCadenceTax,
  withMembershipPriceOptionsTax,
} from './membershipSalesTax';
import {
  membershipPlanPriceOptionsOf,
  membershipPlanPricesOf,
  membershipPlansOf,
} from './membershipTablesQuery';

export async function getMembershipPlanForBusiness(
  supabase: SupabaseClient<Database>,
  businessId: string,
  planId: string
): Promise<OwnerSubscriptionPlan | null> {
  const { data: planRow, error } = await membershipPlansOf(supabase)
    .select('*')
    .eq('id', planId)
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !planRow) return null;

  const { data: priceRows } = await membershipPlanPricesOf(supabase)
    .select('*')
    .eq('plan_id', planId)
    .order('created_at', { ascending: true });

  const { data: optionRows, error: optionsError } =
    await membershipPlanPriceOptionsOf(supabase)
      .select('*')
      .eq('plan_id', planId)
      .order('sort_order', { ascending: true });
  if (optionsError) return null;

  const activeSubscriberCount = await countActivePlanSubscribers(
    supabase,
    businessId,
    planId
  );

  const mapped = mapMembershipPlanToOwner(
    planRow,
    priceRows ?? [],
    activeSubscriberCount,
    optionRows ?? []
  );
  const shopTax = await loadMembershipShopTax(supabase, businessId);
  return {
    ...mapped,
    cadenceOptions: withMembershipCadenceTax(mapped.cadenceOptions, shopTax),
    priceOptions: withMembershipPriceOptionsTax(mapped.priceOptions, shopTax),
  };
}
