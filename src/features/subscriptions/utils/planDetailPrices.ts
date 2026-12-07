import {
  OWNER_CADENCE_PRESETS,
  type OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';
import type { SubscriptionCadenceUnit } from '../types/customerSubscriptionPlan';
import {
  formatCadencePriceSuffix,
  formatSubscriptionPriceCents,
} from './formatSubscriptionPrice';

export interface PlanDetailPriceRow {
  id: string;
  priceCents: number;
  intervalUnit: SubscriptionCadenceUnit;
  intervalCount: number;
  optionName: string | null;
  /** Named options keep their own order. One-price rows stay 0. */
  optionSortOrder: number;
  visitDurationMinutes: number;
  taxCents?: number;
  taxRateBps?: number;
}

function cadenceRank(unit: SubscriptionCadenceUnit, count: number): number {
  const index = OWNER_CADENCE_PRESETS.findIndex(
    preset => preset.intervalUnit === unit && preset.intervalCount === count
  );
  return index === -1 ? 100 + count : index;
}

/** Every billable price on the plan, grouped by schedule then option order. */
export function listPlanDetailPrices(
  plan: OwnerSubscriptionPlan
): PlanDetailPriceRow[] {
  const named = plan.priceOptions ?? [];
  const rows: PlanDetailPriceRow[] =
    named.length > 0
      ? named.flatMap(option =>
          option.prices.map(price => ({
            id: price.id,
            priceCents: price.priceCents,
            intervalUnit: price.intervalUnit,
            intervalCount: price.intervalCount,
            optionName: option.name,
            optionSortOrder: option.sortOrder,
            visitDurationMinutes: option.visitDurationMinutes,
            taxCents: price.taxCents,
            taxRateBps: price.taxRateBps,
          }))
        )
      : plan.cadenceOptions.map(price => ({
          id: price.id,
          priceCents: price.priceCents,
          intervalUnit: price.intervalUnit,
          intervalCount: price.intervalCount,
          optionName: null,
          optionSortOrder: 0,
          visitDurationMinutes: plan.visitDurationMinutes,
          taxCents: price.taxCents,
          taxRateBps: price.taxRateBps,
        }));

  return rows.sort((a, b) => {
    const cadence =
      cadenceRank(a.intervalUnit, a.intervalCount) -
      cadenceRank(b.intervalUnit, b.intervalCount);
    if (cadence !== 0) return cadence;
    if (a.optionSortOrder !== b.optionSortOrder) {
      return a.optionSortOrder - b.optionSortOrder;
    }
    return a.priceCents - b.priceCents;
  });
}

export interface PlanPriceWrite {
  intervalUnit: SubscriptionCadenceUnit;
  intervalCount: number;
  priceCents: number;
}

/** Plan save body with one price removed. Null when that would leave no prices. */
export function planUpdateWithoutPrice(
  plan: OwnerSubscriptionPlan,
  priceId: string
): {
  name: string;
  description: string;
  visitDurationMinutes: number;
  cadenceOptions: PlanPriceWrite[];
  priceOptions: Array<{
    id?: string;
    name: string;
    visitDurationMinutes: number;
    prices: PlanPriceWrite[];
  }>;
} | null {
  const toWrite = (price: {
    intervalUnit: SubscriptionCadenceUnit;
    intervalCount: number;
    priceCents: number;
  }): PlanPriceWrite => ({
    intervalUnit: price.intervalUnit,
    intervalCount: price.intervalCount,
    priceCents: price.priceCents,
  });

  const named = plan.priceOptions ?? [];
  const removesNamedPrice = named.some(option =>
    option.prices.some(price => price.id === priceId)
  );

  if (removesNamedPrice) {
    const priceOptions = named
      .map(option => ({
        id: option.id,
        name: option.name,
        visitDurationMinutes: option.visitDurationMinutes,
        prices: option.prices
          .filter(price => price.id !== priceId)
          .map(toWrite),
      }))
      .filter(option => option.prices.length > 0);
    if (priceOptions.length === 0) return null;
    return {
      name: plan.name,
      description: plan.description,
      visitDurationMinutes: priceOptions[0]!.visitDurationMinutes,
      cadenceOptions: [],
      priceOptions,
    };
  }

  const cadenceOptions = plan.cadenceOptions
    .filter(price => price.id !== priceId)
    .map(toWrite);
  if (
    cadenceOptions.length === 0 ||
    cadenceOptions.length === plan.cadenceOptions.length
  ) {
    return null;
  }
  return {
    name: plan.name,
    description: plan.description,
    visitDurationMinutes: plan.visitDurationMinutes,
    cadenceOptions,
    priceOptions: [],
  };
}

/** Append one price. Named plans match an existing option by name. */
export function planUpdateWithAddedPrice(
  plan: OwnerSubscriptionPlan,
  addition: {
    name?: string;
    visitDurationMinutes?: number;
    intervalUnit: SubscriptionCadenceUnit;
    intervalCount: number;
    priceCents: number;
  }
):
  | {
      ok: true;
      value: {
        name: string;
        description: string;
        visitDurationMinutes: number;
        cadenceOptions: PlanPriceWrite[];
        priceOptions: Array<{
          id?: string;
          name: string;
          visitDurationMinutes: number;
          prices: PlanPriceWrite[];
        }>;
      };
    }
  | { ok: false; error: string } {
  const price: PlanPriceWrite = {
    intervalUnit: addition.intervalUnit,
    intervalCount: addition.intervalCount,
    priceCents: addition.priceCents,
  };
  const named = plan.priceOptions ?? [];

  if (named.length > 0) {
    const optionName = addition.name?.trim() ?? '';
    if (!optionName) return { ok: false, error: 'Each price needs a name.' };
    const minutes = addition.visitDurationMinutes;
    if (!minutes) return { ok: false, error: 'Enter a valid duration.' };

    const match = named.find(
      option => option.name.trim().toLowerCase() === optionName.toLowerCase()
    );
    if (
      match?.prices.some(
        item =>
          item.intervalUnit === price.intervalUnit &&
          item.intervalCount === price.intervalCount
      )
    ) {
      return {
        ok: false,
        error: `${match.name} already has that schedule.`,
      };
    }

    const priceOptions: Array<{
      id?: string;
      name: string;
      visitDurationMinutes: number;
      prices: PlanPriceWrite[];
    }> = named.map(option => ({
      id: option.id,
      name: option.name,
      visitDurationMinutes:
        match && option.id === match.id ? minutes : option.visitDurationMinutes,
      prices: option.prices.map(item => ({
        intervalUnit: item.intervalUnit,
        intervalCount: item.intervalCount,
        priceCents: item.priceCents,
      })),
    }));

    if (match) {
      const target = priceOptions.find(option => option.id === match.id);
      target?.prices.push(price);
    } else {
      priceOptions.push({
        name: optionName,
        visitDurationMinutes: minutes,
        prices: [price],
      });
    }

    return {
      ok: true,
      value: {
        name: plan.name,
        description: plan.description,
        visitDurationMinutes: priceOptions[0]!.visitDurationMinutes,
        cadenceOptions: [],
        priceOptions,
      },
    };
  }

  if (
    plan.cadenceOptions.some(
      item =>
        item.intervalUnit === price.intervalUnit &&
        item.intervalCount === price.intervalCount
    )
  ) {
    return { ok: false, error: 'That schedule is already on this plan.' };
  }

  return {
    ok: true,
    value: {
      name: plan.name,
      description: plan.description,
      visitDurationMinutes: plan.visitDurationMinutes,
      cadenceOptions: [
        ...plan.cadenceOptions.map(item => ({
          intervalUnit: item.intervalUnit,
          intervalCount: item.intervalCount,
          priceCents: item.priceCents,
        })),
        price,
      ],
      priceOptions: [],
    },
  };
}

function sameSchedule(
  price: { intervalUnit: SubscriptionCadenceUnit; intervalCount: number },
  next: { intervalUnit: SubscriptionCadenceUnit; intervalCount: number }
): boolean {
  return (
    price.intervalUnit === next.intervalUnit &&
    price.intervalCount === next.intervalCount
  );
}

/** Replace one existing price. Named plans can rename or move that price. */
export function planUpdateWithEditedPrice(
  plan: OwnerSubscriptionPlan,
  priceId: string,
  next: {
    name?: string;
    visitDurationMinutes?: number;
    intervalUnit: SubscriptionCadenceUnit;
    intervalCount: number;
    priceCents: number;
  }
):
  | {
      ok: true;
      value: {
        name: string;
        description: string;
        visitDurationMinutes: number;
        cadenceOptions: PlanPriceWrite[];
        priceOptions: Array<{
          id?: string;
          name: string;
          visitDurationMinutes: number;
          prices: PlanPriceWrite[];
        }>;
      };
    }
  | { ok: false; error: string } {
  const edited: PlanPriceWrite = {
    intervalUnit: next.intervalUnit,
    intervalCount: next.intervalCount,
    priceCents: next.priceCents,
  };
  const named = plan.priceOptions ?? [];

  if (named.length > 0) {
    const owner = named.find(option =>
      option.prices.some(price => price.id === priceId)
    );
    if (!owner) {
      return { ok: false, error: 'That price is no longer on this plan.' };
    }
    const optionName = next.name?.trim() ?? '';
    if (!optionName) return { ok: false, error: 'Each price needs a name.' };
    const minutes = next.visitDurationMinutes;
    if (!minutes) return { ok: false, error: 'Enter a valid duration.' };

    const toWrite = (price: {
      intervalUnit: SubscriptionCadenceUnit;
      intervalCount: number;
      priceCents: number;
    }): PlanPriceWrite => ({
      intervalUnit: price.intervalUnit,
      intervalCount: price.intervalCount,
      priceCents: price.priceCents,
    });

    const priceOptions: Array<{
      id?: string;
      name: string;
      visitDurationMinutes: number;
      prices: PlanPriceWrite[];
    }> = named.map(option => ({
      id: option.id,
      name: option.name,
      visitDurationMinutes: option.visitDurationMinutes,
      prices: option.prices.filter(price => price.id !== priceId).map(toWrite),
    }));

    const sameOption =
      owner.name.trim().toLowerCase() === optionName.toLowerCase();
    const other = priceOptions.find(
      option =>
        option.id !== owner.id &&
        option.name.trim().toLowerCase() === optionName.toLowerCase()
    );

    if (other) {
      if (other.prices.some(price => sameSchedule(price, edited))) {
        return {
          ok: false,
          error: `${other.name} already has that schedule.`,
        };
      }
      other.visitDurationMinutes = minutes;
      other.prices.push(edited);
    } else if (sameOption || owner.prices.length === 1) {
      const current = priceOptions.find(option => option.id === owner.id);
      if (!current) {
        return { ok: false, error: 'That price is no longer on this plan.' };
      }
      if (current.prices.some(price => sameSchedule(price, edited))) {
        return {
          ok: false,
          error: `${optionName} already has that schedule.`,
        };
      }
      current.name = optionName;
      current.visitDurationMinutes = minutes;
      current.prices.push(edited);
    } else {
      priceOptions.push({
        name: optionName,
        visitDurationMinutes: minutes,
        prices: [edited],
      });
    }

    const kept = priceOptions.filter(option => option.prices.length > 0);
    if (kept.length === 0) {
      return { ok: false, error: 'A plan needs at least one price.' };
    }
    return {
      ok: true,
      value: {
        name: plan.name,
        description: plan.description,
        visitDurationMinutes: kept[0]!.visitDurationMinutes,
        cadenceOptions: [],
        priceOptions: kept,
      },
    };
  }

  const existing = plan.cadenceOptions.find(price => price.id === priceId);
  if (!existing) {
    return { ok: false, error: 'That price is no longer on this plan.' };
  }
  if (
    plan.cadenceOptions.some(
      price => price.id !== priceId && sameSchedule(price, edited)
    )
  ) {
    return { ok: false, error: 'That schedule is already on this plan.' };
  }

  return {
    ok: true,
    value: {
      name: plan.name,
      description: plan.description,
      visitDurationMinutes: plan.visitDurationMinutes,
      cadenceOptions: plan.cadenceOptions.map(price =>
        price.id === priceId
          ? edited
          : {
              intervalUnit: price.intervalUnit,
              intervalCount: price.intervalCount,
              priceCents: price.priceCents,
            }
      ),
      priceOptions: [],
    },
  };
}

/** Same prices, with a new name and description. Null when the plan has no prices. */
export function planUpdateWithDetails(
  plan: OwnerSubscriptionPlan,
  details: { name: string; description: string }
): {
  name: string;
  description: string;
  visitDurationMinutes: number;
  cadenceOptions: PlanPriceWrite[];
  priceOptions: Array<{
    id?: string;
    name: string;
    visitDurationMinutes: number;
    prices: PlanPriceWrite[];
  }>;
} | null {
  const toWrite = (price: {
    intervalUnit: SubscriptionCadenceUnit;
    intervalCount: number;
    priceCents: number;
  }): PlanPriceWrite => ({
    intervalUnit: price.intervalUnit,
    intervalCount: price.intervalCount,
    priceCents: price.priceCents,
  });
  const name = details.name.trim();
  const description = details.description;
  const named = (plan.priceOptions ?? [])
    .map(option => ({
      id: option.id,
      name: option.name,
      visitDurationMinutes: option.visitDurationMinutes,
      prices: option.prices.map(toWrite),
    }))
    .filter(option => option.prices.length > 0);

  if (named.length > 0) {
    return {
      name,
      description,
      visitDurationMinutes: named[0]!.visitDurationMinutes,
      cadenceOptions: [],
      priceOptions: named,
    };
  }
  if (plan.cadenceOptions.length === 0) return null;
  return {
    name,
    description,
    visitDurationMinutes: plan.visitDurationMinutes,
    cadenceOptions: plan.cadenceOptions.map(toWrite),
    priceOptions: [],
  };
}

/** Title line under the plan name. One price keeps its schedule. */
export function formatPlanPriceSummary(rows: PlanDetailPriceRow[]): string {
  if (rows.length === 0) return 'No prices';
  const lowest = rows.reduce((current, row) =>
    row.priceCents < current.priceCents ? row : current
  );
  if (rows.length === 1) {
    return `${formatSubscriptionPriceCents(lowest.priceCents)}${formatCadencePriceSuffix(lowest)}`;
  }
  const countLabel = `${rows.length} prices`;
  return `${countLabel} · From ${formatSubscriptionPriceCents(lowest.priceCents)}`;
}
