import type { PublicBookingFlowLocale } from '@/constants/routes';
import { publicBookingUi } from '@/libs/i18n/publicBookingUi';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';

/** Keeps cents when the amount is not a whole dollar. */
export function formatMembershipAmountCents(cents: number): string {
  const rounded = Math.max(0, Math.round(cents));
  const hasCents = rounded % 100 !== 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(rounded / 100);
}

export function formatSubscriptionPriceCents(
  priceCents: number,
  locale: PublicBookingFlowLocale = 'en'
): string {
  if (priceCents <= 0) {
    return publicBookingUi(locale).subscriptions.contactForPrice;
  }
  return `$${(priceCents / 100).toFixed(0)}`;
}

/** Plain period for owner price display, e.g. "month", "2 weeks". */
export function formatCadencePricePeriod(
  option: Pick<SubscriptionCadenceOption, 'intervalUnit' | 'intervalCount'>
): string {
  const count = Math.max(1, option.intervalCount);
  if (option.intervalUnit === 'week') {
    return count === 1 ? 'week' : `${count} weeks`;
  }
  if (option.intervalUnit === 'month') {
    return count === 1 ? 'month' : `${count} months`;
  }
  return count === 1 ? 'year' : `${count} years`;
}

/** Short suffix next to the price, e.g. "/mo", "/2wk". */
export function formatCadencePriceSuffix(
  option: Pick<SubscriptionCadenceOption, 'intervalUnit' | 'intervalCount'>,
  locale: PublicBookingFlowLocale = 'en'
): string {
  const { intervalUnit, intervalCount } = option;
  const count = Math.max(1, intervalCount);
  const suffix = publicBookingUi(locale).subscriptions.cadenceSuffix;

  if (intervalUnit === 'week') {
    return count === 1 ? suffix.week : suffix.weeks(count);
  }
  if (intervalUnit === 'month') {
    return count === 1 ? suffix.month : suffix.months(count);
  }
  return count === 1 ? suffix.year : suffix.years(count);
}

/** Human label for the cadence picker, e.g. "Every 2 weeks". */
export function formatCadenceOptionLabel(
  option: Pick<SubscriptionCadenceOption, 'intervalUnit' | 'intervalCount'>,
  locale: PublicBookingFlowLocale = 'en'
): string {
  const { intervalUnit, intervalCount } = option;
  const count = Math.max(1, intervalCount);
  const labels = publicBookingUi(locale).subscriptions.cadenceLabel;

  if (intervalUnit === 'week') {
    return count === 1 ? labels.weekly : labels.everyWeeks(count);
  }
  if (intervalUnit === 'month') {
    return count === 1 ? labels.monthly : labels.everyMonths(count);
  }
  return count === 1 ? labels.yearly : labels.everyYears(count);
}

/** Every billable price on a plan, whether it is one price or a named option. */
export function collectPlanPrices(plan: {
  cadenceOptions: SubscriptionCadenceOption[];
  priceOptions?: Array<{ prices: SubscriptionCadenceOption[] }>;
}): SubscriptionCadenceOption[] {
  const byId = new Map<string, SubscriptionCadenceOption>();
  for (const price of plan.cadenceOptions) byId.set(price.id, price);
  for (const option of plan.priceOptions ?? []) {
    for (const price of option.prices) byId.set(price.id, price);
  }
  return [...byId.values()];
}

export function lowestPlanPrice(
  prices: SubscriptionCadenceOption[]
): SubscriptionCadenceOption | null {
  return prices.reduce<SubscriptionCadenceOption | null>((lowest, price) => {
    if (!lowest || price.priceCents < lowest.priceCents) return price;
    return lowest;
  }, null);
}
