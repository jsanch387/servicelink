import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import type { MembershipPlanPriceOptionWrite } from './parseMembershipPlanWriteBody';
import { getBusinessStripeConnectAccountId } from './getBusinessStripeConnectAccountId';
import {
  mapMembershipPlanToOwner,
  normalizePlanDescriptionForStorage,
} from './mapMembershipPlanRow';
import {
  logMemberships,
  shortIdForLog,
  shortStripeIdForLog,
  supabaseErrorForLogs,
} from './membershipsTransactionLog';
import {
  membershipPlanPriceOptionsOf,
  membershipPlanPricesOf,
  membershipPlansOf,
} from './membershipTablesQuery';
import {
  loadMembershipShopTax,
  membershipTaxColumns,
} from './membershipSalesTax';
import { syncMembershipPlanStripeCatalog } from './syncMembershipPlanStripeCatalog';

type PlanRow = Database['public']['Tables']['membership_plans']['Row'];
type PriceRow = Database['public']['Tables']['membership_plan_prices']['Row'];
type OptionRow =
  Database['public']['Tables']['membership_plan_price_options']['Row'];

export type CreateMembershipPlanInput = {
  name: string;
  description: string;
  visitDurationMinutes?: number;
  cadenceOptions: Array<
    Pick<
      SubscriptionCadenceOption,
      'intervalUnit' | 'intervalCount' | 'priceCents'
    >
  >;
  priceOptions?: MembershipPlanPriceOptionWrite[];
  isPublished?: boolean;
};

export async function createMembershipPlanForBusiness(
  supabase: SupabaseClient<Database>,
  businessId: string,
  input: CreateMembershipPlanInput,
  requestId?: string
): Promise<
  { ok: true; plan: OwnerSubscriptionPlan } | { ok: false; error: string }
> {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'Plan name is required.' };
  }
  const priceOptions = input.priceOptions ?? [];
  if (!priceOptions.length && !input.cadenceOptions.length) {
    return { ok: false, error: 'Add at least one pricing option.' };
  }

  const connect = await getBusinessStripeConnectAccountId(supabase, businessId);
  if (!connect.ok) {
    logMemberships(requestId, 'warn', 'create.connect_missing', {
      businessId: shortIdForLog(businessId),
      reason: connect.error.slice(0, 120),
    });
    return { ok: false, error: connect.error };
  }

  const description = normalizePlanDescriptionForStorage(input.description);

  const visitDurationMinutes =
    input.visitDurationMinutes ?? MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT;

  const { data: planData, error: planError } = await membershipPlansOf(supabase)
    .insert({
      business_id: businessId,
      name,
      description,
      visit_duration_minutes: visitDurationMinutes,
      is_published: input.isPublished !== false,
      is_popular: false,
      sort_order: 0,
    })
    .select('*')
    .single();

  const planRow = planData as PlanRow | null;
  if (planError || !planRow) {
    logMemberships(requestId, 'error', 'create.plan_insert_failed', {
      businessId: shortIdForLog(businessId),
      ...supabaseErrorForLogs(planError),
    });
    return {
      ok: false,
      error: planError?.message ?? 'Could not create plan.',
    };
  }

  const shopTax = await loadMembershipShopTax(supabase, businessId);
  let optionRows: OptionRow[] = [];
  let priceInserts: Array<Record<string, unknown>> = [];

  if (priceOptions.length > 0) {
    const optionInserts = priceOptions.map((option, index) => ({
      plan_id: planRow.id,
      business_id: businessId,
      name: option.name,
      visit_duration_minutes: option.visitDurationMinutes,
      sort_order: index,
    }));
    const { data: optionData, error: optionError } =
      await membershipPlanPriceOptionsOf(supabase)
        .insert(optionInserts)
        .select('*');
    optionRows = (optionData ?? []) as OptionRow[];
    if (optionError || optionRows.length !== priceOptions.length) {
      await membershipPlansOf(supabase).delete().eq('id', planRow.id);
      logMemberships(requestId, 'error', 'create.options_insert_failed', {
        businessId: shortIdForLog(businessId),
        planId: shortIdForLog(planRow.id),
        rolledBack: true,
        ...supabaseErrorForLogs(optionError),
      });
      return {
        ok: false,
        error: optionError?.message ?? 'Could not save price options.',
      };
    }

    const optionByName = new Map(
      optionRows.map(row => [row.name.trim().toLowerCase(), row])
    );
    let firstPrice = true;
    for (const option of priceOptions) {
      const optionRow = optionByName.get(option.name.toLowerCase());
      if (!optionRow) continue;
      for (const price of option.prices) {
        priceInserts.push({
          plan_id: planRow.id,
          business_id: businessId,
          price_option_id: optionRow.id,
          interval_unit: price.intervalUnit,
          interval_count: price.intervalCount,
          price_cents: price.priceCents,
          ...membershipTaxColumns(price.priceCents, shopTax),
          currency: 'usd',
          is_default: firstPrice,
        });
        firstPrice = false;
      }
    }
  } else {
    priceInserts = input.cadenceOptions.map((option, index) => ({
      plan_id: planRow.id,
      business_id: businessId,
      interval_unit: option.intervalUnit,
      interval_count: option.intervalCount,
      price_cents: option.priceCents,
      ...membershipTaxColumns(option.priceCents, shopTax),
      currency: 'usd',
      is_default: index === 0,
    }));
  }

  const { data: priceData, error: priceError } = await membershipPlanPricesOf(
    supabase
  )
    .insert(priceInserts)
    .select('*');

  const priceRows = (priceData ?? []) as PriceRow[];
  if (priceError) {
    await membershipPlansOf(supabase).delete().eq('id', planRow.id);
    logMemberships(requestId, 'error', 'create.prices_insert_failed', {
      businessId: shortIdForLog(businessId),
      planId: shortIdForLog(planRow.id),
      rolledBack: true,
      ...supabaseErrorForLogs(priceError),
    });
    return { ok: false, error: priceError.message };
  }

  const sync = await syncMembershipPlanStripeCatalog(
    supabase,
    connect.stripeAccountId,
    planRow,
    priceRows,
    requestId
  );

  if (!sync.ok) {
    await membershipPlansOf(supabase).delete().eq('id', planRow.id);
    logMemberships(requestId, 'error', 'create.stripe_sync_failed', {
      businessId: shortIdForLog(businessId),
      planId: shortIdForLog(planRow.id),
      stripeAccountId: shortStripeIdForLog(connect.stripeAccountId),
      rolledBack: true,
      reason: sync.error.slice(0, 120),
    });
    return { ok: false, error: sync.error };
  }

  return {
    ok: true,
    plan: mapMembershipPlanToOwner(sync.plan, sync.prices, 0, optionRows),
  };
}
