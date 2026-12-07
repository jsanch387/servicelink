import type { Database } from '@/libs/supabase/client';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import type {
  CustomerSubscriptionPlan,
  SubscriptionCadenceOption,
  SubscriptionCadenceUnit,
} from '../types/customerSubscriptionPlan';
import type {
  OwnerPlanPriceOption,
  OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';

type PlanRow = Database['public']['Tables']['membership_plans']['Row'];
type PriceRow = Database['public']['Tables']['membership_plan_prices']['Row'];
type OptionRow =
  Database['public']['Tables']['membership_plan_price_options']['Row'];

function planVisitDurationMinutes(plan: PlanRow): number {
  const minutes = plan.visit_duration_minutes;
  if (
    typeof minutes === 'number' &&
    Number.isInteger(minutes) &&
    minutes >= 30
  ) {
    return minutes;
  }
  return MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT;
}

const CADENCE_UNITS = new Set<SubscriptionCadenceUnit>([
  'week',
  'month',
  'year',
]);

function asCadenceUnit(value: string): SubscriptionCadenceUnit {
  if (CADENCE_UNITS.has(value as SubscriptionCadenceUnit)) {
    return value as SubscriptionCadenceUnit;
  }
  return 'month';
}

function mapCadenceOptions(
  prices: PriceRow[],
  optionsById: Map<string, OptionRow>
): SubscriptionCadenceOption[] {
  const sorted = [...prices].sort((a, b) => {
    if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
    return a.created_at.localeCompare(b.created_at);
  });

  return sorted.map(price => {
    const option = price.price_option_id
      ? optionsById.get(price.price_option_id)
      : undefined;
    return {
      id: price.id,
      intervalUnit: asCadenceUnit(price.interval_unit),
      intervalCount: price.interval_count,
      priceCents: price.price_cents,
      isDefault: price.is_default,
      optionId: option?.id,
      optionName: option?.name,
      visitDurationMinutes: option?.visit_duration_minutes,
    };
  });
}

function mapPriceOptions(
  options: OptionRow[],
  prices: PriceRow[],
  optionsById: Map<string, OptionRow>
): OwnerPlanPriceOption[] {
  return [...options]
    .sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    )
    .map(option => ({
      id: option.id,
      name: option.name,
      visitDurationMinutes: option.visit_duration_minutes,
      sortOrder: option.sort_order,
      prices: mapCadenceOptions(
        prices.filter(price => price.price_option_id === option.id),
        optionsById
      ),
    }));
}

export {
  normalizePlanDescriptionForStorage,
  planDescriptionForDisplay,
} from '../utils/planDescription';

export function mapMembershipPlanToOwner(
  plan: PlanRow,
  prices: PriceRow[],
  activeSubscriberCount = 0,
  options: OptionRow[] = []
): OwnerSubscriptionPlan {
  const optionsById = new Map(options.map(option => [option.id, option]));
  const priceOptions = mapPriceOptions(options, prices, optionsById);
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    visitDurationMinutes: planVisitDurationMinutes(plan),
    cadenceOptions: mapCadenceOptions(
      prices.filter(price => !price.price_option_id),
      optionsById
    ),
    priceOptions,
    createdAt: plan.created_at,
    isPublished: plan.is_published,
    activeSubscriberCount,
  };
}

export function mapMembershipPlanToCustomer(
  plan: PlanRow,
  prices: PriceRow[],
  options: OptionRow[] = []
): CustomerSubscriptionPlan {
  const optionsById = new Map(options.map(option => [option.id, option]));
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    visitDurationMinutes: planVisitDurationMinutes(plan),
    cadenceOptions: mapCadenceOptions(prices, optionsById),
    isPopular: plan.is_popular,
  };
}
