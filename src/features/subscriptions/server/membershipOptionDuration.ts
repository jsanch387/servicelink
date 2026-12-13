import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  membershipPlanPriceOptionsOf,
  membershipPlanPricesOf,
} from './membershipTablesQuery';

/** Visit length for a price. Named options override the plan length. */
export async function visitDurationForMembershipPrice(
  supabase: SupabaseClient<Database>,
  priceId: string | null | undefined,
  planMinutes: number
): Promise<number> {
  const id = priceId?.trim();
  if (!id) return planMinutes;

  const { data: price } = await membershipPlanPricesOf(supabase)
    .select('price_option_id')
    .eq('id', id)
    .maybeSingle();
  const optionId =
    typeof price?.price_option_id === 'string' ? price.price_option_id : '';
  if (!optionId) return planMinutes;

  const { data: option } = await membershipPlanPriceOptionsOf(supabase)
    .select('visit_duration_minutes')
    .eq('id', optionId)
    .maybeSingle();
  const minutes = option?.visit_duration_minutes;
  if (typeof minutes === 'number' && minutes >= 30) return minutes;
  return planMinutes;
}

export async function visitDurationsByPriceId(
  supabase: SupabaseClient<Database>,
  priceIds: string[]
): Promise<Map<string, number>> {
  const durations = new Map<string, number>();
  const ids = [...new Set(priceIds.map(id => id.trim()).filter(Boolean))];
  if (ids.length === 0) return durations;

  const { data: prices } = await membershipPlanPricesOf(supabase)
    .select('id, price_option_id')
    .in('id', ids);
  const optionIds = [
    ...new Set(
      (prices ?? [])
        .map(price => price.price_option_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    ),
  ];
  if (optionIds.length === 0) return durations;

  const { data: options } = await membershipPlanPriceOptionsOf(supabase)
    .select('id, visit_duration_minutes')
    .in('id', optionIds);
  const minutesByOption = new Map<string, number>();
  for (const option of options ?? []) {
    const minutes = option.visit_duration_minutes;
    if (typeof minutes === 'number' && minutes >= 30) {
      minutesByOption.set(String(option.id), minutes);
    }
  }
  for (const price of prices ?? []) {
    const minutes = price.price_option_id
      ? minutesByOption.get(String(price.price_option_id))
      : undefined;
    if (minutes) durations.set(String(price.id), minutes);
  }
  return durations;
}
