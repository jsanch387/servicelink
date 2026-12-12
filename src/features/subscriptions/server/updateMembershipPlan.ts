import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import { formatCadenceOptionLabel } from '../utils/formatSubscriptionPrice';
import type { CreateMembershipPlanInput } from './createMembershipPlan';
import { countActivePriceSubscribers } from './countActivePlanSubscribers';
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
  loadMembershipShopTax,
  membershipTaxColumns,
} from './membershipSalesTax';
import { membershipPlanPriceOptionsOf } from './membershipTablesQuery';
import {
  archiveRemovedMembershipStripePrices,
  syncMembershipPlanStripeCatalog,
} from './syncMembershipPlanStripeCatalog';

type PlanRow = Database['public']['Tables']['membership_plans']['Row'];
type PriceRow = Database['public']['Tables']['membership_plan_prices']['Row'];
type OptionRow =
  Database['public']['Tables']['membership_plan_price_options']['Row'];
type PlanUpdate = Database['public']['Tables']['membership_plans']['Update'];
type PriceInsert =
  Database['public']['Tables']['membership_plan_prices']['Insert'];
type PriceUpdate =
  Database['public']['Tables']['membership_plan_prices']['Update'];

function cadenceKey(unit: string, count: number): string {
  return `${unit}:${count}`;
}

export async function updateMembershipPlanForBusiness(
  supabase: SupabaseClient<Database>,
  businessId: string,
  planId: string,
  input: CreateMembershipPlanInput,
  requestId?: string
): Promise<
  { ok: true; plan: OwnerSubscriptionPlan } | { ok: false; error: string }
> {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'Plan name is required.' };
  }
  if (
    !(input.priceOptions ?? []).length &&
    !input.cadenceOptions.length
  ) {
    return { ok: false, error: 'Add at least one pricing option.' };
  }

  const connect = await getBusinessStripeConnectAccountId(supabase, businessId);
  if (!connect.ok) {
    logMemberships(requestId, 'warn', 'update.connect_missing', {
      businessId: shortIdForLog(businessId),
      planId: shortIdForLog(planId),
      reason: connect.error.slice(0, 120),
    });
    return { ok: false, error: connect.error };
  }

  const { data: existingPlan, error: existingError } = await supabase
    .from('membership_plans')
    .select('id')
    .eq('id', planId)
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .maybeSingle();

  if (existingError) {
    return { ok: false, error: existingError.message };
  }
  if (!existingPlan) {
    return { ok: false, error: 'Plan not found.' };
  }

  const { data: priceData, error: pricesLoadError } = await supabase
    .from('membership_plan_prices')
    .select('*')
    .eq('plan_id', planId)
    .eq('business_id', businessId);

  if (pricesLoadError) {
    return { ok: false, error: pricesLoadError.message };
  }

  const existingPrices = (priceData ?? []) as PriceRow[];

  if ((input.priceOptions ?? []).length > 0) {
    return saveNamedPriceOptions({
      supabase,
      businessId,
      planId,
      input,
      existingPrices,
      stripeAccountId: connect.stripeAccountId,
      requestId,
    });
  }

  const singlePrices = existingPrices.filter(price => !price.price_option_id);
  const namedPrices = existingPrices.filter(price => price.price_option_id);
  const existingByKey = new Map(
    singlePrices.map(price => [
      cadenceKey(price.interval_unit, price.interval_count),
      price,
    ])
  );
  const nextKeys = new Set(
    input.cadenceOptions.map(option =>
      cadenceKey(option.intervalUnit, option.intervalCount)
    )
  );

  const toDelete = [
    ...namedPrices,
    ...singlePrices.filter(
      price =>
        !nextKeys.has(cadenceKey(price.interval_unit, price.interval_count))
    ),
  ];

  // Block removing a cadence that still has active subscribers.
  for (const price of toDelete) {
    const activeOnPrice = await countActivePriceSubscribers(
      supabase,
      businessId,
      price.id
    );
    if (activeOnPrice > 0) {
      const label = formatCadenceOptionLabel({
        intervalUnit: price.interval_unit as 'week' | 'month' | 'year',
        intervalCount: price.interval_count,
      });
      const reason =
        activeOnPrice === 1
          ? `Can't remove ${label} — 1 customer is still subscribed to that option.`
          : `Can't remove ${label} — ${activeOnPrice} customers are still subscribed to that option.`;
      logMemberships(requestId, 'warn', 'update.cadence_remove_blocked', {
        businessId: shortIdForLog(businessId),
        planId: shortIdForLog(planId),
        priceId: shortIdForLog(price.id),
        activeOnPrice,
        reason: reason.slice(0, 120),
      });
      return { ok: false, error: reason };
    }
  }

  const description = normalizePlanDescriptionForStorage(input.description);

  const planUpdate = {
    name,
    description,
    visit_duration_minutes:
      input.visitDurationMinutes ?? MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT,
  } satisfies PlanUpdate;

  const { data: planData, error: planError } = await supabase
    .from('membership_plans')
    // Local Database types currently resolve membership writes to `never`.
    .update(planUpdate as never)
    .eq('id', planId)
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .select('*')
    .single();

  const planRow = planData as PlanRow | null;
  if (planError || !planRow) {
    return {
      ok: false,
      error: planError?.message ?? 'Could not update plan.',
    };
  }

  const shopTax = await loadMembershipShopTax(supabase, businessId);
  const updatedPrices: PriceRow[] = [];

  for (let index = 0; index < input.cadenceOptions.length; index += 1) {
    const option = input.cadenceOptions[index]!;
    const key = cadenceKey(option.intervalUnit, option.intervalCount);
    const existing = existingByKey.get(key);
    const isDefault = index === 0;

    if (existing) {
      const priceUpdate = {
        price_cents: option.priceCents,
        ...membershipTaxColumns(option.priceCents, shopTax),
        is_default: isDefault,
      } satisfies PriceUpdate;

      const { data: updatedData, error: updateError } = await supabase
        .from('membership_plan_prices')
        .update(priceUpdate as never)
        .eq('id', existing.id)
        .eq('business_id', businessId)
        .select('*')
        .single();

      const updated = updatedData as PriceRow | null;
      if (updateError || !updated) {
        return {
          ok: false,
          error: updateError?.message ?? 'Could not update pricing.',
        };
      }
      updatedPrices.push(updated);
    } else {
      const priceInsert = {
        plan_id: planId,
        business_id: businessId,
        interval_unit: option.intervalUnit,
        interval_count: option.intervalCount,
        price_cents: option.priceCents,
        ...membershipTaxColumns(option.priceCents, shopTax),
        currency: 'usd',
        is_default: isDefault,
      } satisfies PriceInsert;

      const { data: insertedData, error: insertError } = await supabase
        .from('membership_plan_prices')
        .insert(priceInsert as never)
        .select('*')
        .single();

      const inserted = insertedData as PriceRow | null;
      if (insertError || !inserted) {
        return {
          ok: false,
          error: insertError?.message ?? 'Could not add pricing.',
        };
      }
      updatedPrices.push(inserted);
    }
  }

  if (toDelete.length > 0) {
    await archiveRemovedMembershipStripePrices(
      connect.stripeAccountId,
      toDelete,
      requestId
    );

    const { error: deleteError } = await supabase
      .from('membership_plan_prices')
      .delete()
      .in(
        'id',
        toDelete.map(price => price.id)
      )
      .eq('business_id', businessId);

    if (deleteError) {
      logMemberships(requestId, 'error', 'update.cadence_delete_failed', {
        businessId: shortIdForLog(businessId),
        planId: shortIdForLog(planId),
        removedCount: toDelete.length,
        ...supabaseErrorForLogs(deleteError),
      });
      return { ok: false, error: deleteError.message };
    }
  }

  if (namedPrices.length > 0) {
    const { error: optionDeleteError } = await membershipPlanPriceOptionsOf(
      supabase
    )
      .delete()
      .eq('plan_id', planId)
      .eq('business_id', businessId);
    if (optionDeleteError) {
      return { ok: false, error: optionDeleteError.message };
    }
  }

  const sync = await syncMembershipPlanStripeCatalog(
    supabase,
    connect.stripeAccountId,
    planRow,
    updatedPrices,
    requestId
  );

  if (!sync.ok) {
    logMemberships(requestId, 'error', 'update.stripe_sync_failed', {
      businessId: shortIdForLog(businessId),
      planId: shortIdForLog(planId),
      stripeAccountId: shortStripeIdForLog(connect.stripeAccountId),
      reason: sync.error.slice(0, 120),
    });
    return { ok: false, error: sync.error };
  }

  return {
    ok: true,
    plan: mapMembershipPlanToOwner(sync.plan, sync.prices),
  };
}

async function saveNamedPriceOptions(args: {
  supabase: SupabaseClient<Database>;
  businessId: string;
  planId: string;
  input: CreateMembershipPlanInput;
  existingPrices: PriceRow[];
  stripeAccountId: string;
  requestId?: string;
}): Promise<
  { ok: true; plan: OwnerSubscriptionPlan } | { ok: false; error: string }
> {
  const {
    supabase,
    businessId,
    planId,
    input,
    existingPrices,
    stripeAccountId,
    requestId,
  } = args;
  const priceOptions = input.priceOptions ?? [];

  const { data: optionData, error: optionsError } =
    await membershipPlanPriceOptionsOf(supabase)
      .select('*')
      .eq('plan_id', planId)
      .eq('business_id', businessId);
  if (optionsError) return { ok: false, error: optionsError.message };

  const existingOptions = (optionData ?? []) as OptionRow[];
  const existingOptionById = new Map(
    existingOptions.map(option => [option.id, option])
  );
  const keptOptionIds = new Set<string>();
  for (const option of priceOptions) {
    if (option.id && existingOptionById.has(option.id)) {
      keptOptionIds.add(option.id);
    }
  }

  const toDelete = existingPrices.filter(price => {
    if (!price.price_option_id || !keptOptionIds.has(price.price_option_id)) {
      return true;
    }
    const next = priceOptions.find(
      option => option.id === price.price_option_id
    );
    return !next?.prices.some(
      item =>
        item.intervalUnit === price.interval_unit &&
        item.intervalCount === price.interval_count
    );
  });

  for (const price of toDelete) {
    const activeOnPrice = await countActivePriceSubscribers(
      supabase,
      businessId,
      price.id
    );
    if (activeOnPrice > 0) {
      const label = formatCadenceOptionLabel({
        intervalUnit: price.interval_unit as 'week' | 'month' | 'year',
        intervalCount: price.interval_count,
      });
      const reason =
        activeOnPrice === 1
          ? `Can't remove ${label} — 1 customer is still subscribed to that price.`
          : `Can't remove ${label} — ${activeOnPrice} customers are still subscribed to that price.`;
      return { ok: false, error: reason };
    }
  }

  const description = normalizePlanDescriptionForStorage(input.description);
  const { data: planData, error: planError } = await supabase
    .from('membership_plans')
    .update({
      name: input.name.trim(),
      description,
      visit_duration_minutes:
        priceOptions[0]?.visitDurationMinutes ??
        input.visitDurationMinutes ??
        MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT,
    } satisfies PlanUpdate as never)
    .eq('id', planId)
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .select('*')
    .single();

  const planRow = planData as PlanRow | null;
  if (planError || !planRow) {
    return { ok: false, error: planError?.message ?? 'Could not update plan.' };
  }

  const shopTax = await loadMembershipShopTax(supabase, businessId);
  const savedOptions: OptionRow[] = [];

  for (let index = 0; index < priceOptions.length; index += 1) {
    const option = priceOptions[index]!;
    const existing = option.id ? existingOptionById.get(option.id) : undefined;
    if (existing) {
      const { data, error } = await membershipPlanPriceOptionsOf(supabase)
        .update({
          name: option.name,
          visit_duration_minutes: option.visitDurationMinutes,
          sort_order: index,
        })
        .eq('id', existing.id)
        .eq('business_id', businessId)
        .select('*')
        .single();
      if (error || !data) {
        return {
          ok: false,
          error: error?.message ?? 'Could not update a price option.',
        };
      }
      savedOptions.push(data as OptionRow);
    } else {
      const { data, error } = await membershipPlanPriceOptionsOf(supabase)
        .insert({
          plan_id: planId,
          business_id: businessId,
          name: option.name,
          visit_duration_minutes: option.visitDurationMinutes,
          sort_order: index,
        })
        .select('*')
        .single();
      if (error || !data) {
        return {
          ok: false,
          error: error?.message ?? 'Could not add a price option.',
        };
      }
      savedOptions.push(data as OptionRow);
    }
  }

  const optionIdByName = new Map(
    savedOptions.map(option => [option.name.trim().toLowerCase(), option.id])
  );
  const existingByKey = new Map(
    existingPrices
      .filter(price => price.price_option_id)
      .map(price => [
        `${price.price_option_id}:${cadenceKey(price.interval_unit, price.interval_count)}`,
        price,
      ])
  );
  const updatedPrices: PriceRow[] = [];
  let firstPrice = true;

  for (const option of priceOptions) {
    const optionId = optionIdByName.get(option.name.toLowerCase());
    if (!optionId) {
      return { ok: false, error: 'Could not save a price option.' };
    }
    for (const price of option.prices) {
      const existing = existingByKey.get(
        `${optionId}:${cadenceKey(price.intervalUnit, price.intervalCount)}`
      );
      if (existing) {
        const { data, error } = await supabase
          .from('membership_plan_prices')
          .update({
            price_cents: price.priceCents,
            ...membershipTaxColumns(price.priceCents, shopTax),
            is_default: firstPrice,
          } satisfies PriceUpdate as never)
          .eq('id', existing.id)
          .eq('business_id', businessId)
          .select('*')
          .single();
        if (error || !data) {
          return {
            ok: false,
            error: error?.message ?? 'Could not update pricing.',
          };
        }
        updatedPrices.push(data as PriceRow);
      } else {
        const { data, error } = await supabase
          .from('membership_plan_prices')
          .insert({
            plan_id: planId,
            business_id: businessId,
            price_option_id: optionId,
            interval_unit: price.intervalUnit,
            interval_count: price.intervalCount,
            price_cents: price.priceCents,
            ...membershipTaxColumns(price.priceCents, shopTax),
            currency: 'usd',
            is_default: firstPrice,
          } satisfies PriceInsert as never)
          .select('*')
          .single();
        if (error || !data) {
          return {
            ok: false,
            error: error?.message ?? 'Could not add pricing.',
          };
        }
        updatedPrices.push(data as PriceRow);
      }
      firstPrice = false;
    }
  }

  if (toDelete.length > 0) {
    await archiveRemovedMembershipStripePrices(
      stripeAccountId,
      toDelete,
      requestId
    );
    const { error: deleteError } = await supabase
      .from('membership_plan_prices')
      .delete()
      .in(
        'id',
        toDelete.map(price => price.id)
      )
      .eq('business_id', businessId);
    if (deleteError) return { ok: false, error: deleteError.message };
  }

  const savedIds = new Set(savedOptions.map(option => option.id));
  const unusedOptionIds = existingOptions
    .map(option => option.id)
    .filter(id => !savedIds.has(id));
  if (unusedOptionIds.length > 0) {
    const { error: optionDeleteError } = await membershipPlanPriceOptionsOf(
      supabase
    )
      .delete()
      .in('id', unusedOptionIds)
      .eq('business_id', businessId);
    if (optionDeleteError)
      return { ok: false, error: optionDeleteError.message };
  }

  const sync = await syncMembershipPlanStripeCatalog(
    supabase,
    stripeAccountId,
    planRow,
    updatedPrices,
    requestId
  );
  if (!sync.ok) return { ok: false, error: sync.error };

  return {
    ok: true,
    plan: mapMembershipPlanToOwner(sync.plan, sync.prices, 0, savedOptions),
  };
}
