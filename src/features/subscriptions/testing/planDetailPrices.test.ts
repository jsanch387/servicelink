import { describe, expect, it } from 'vitest';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import {
  formatPlanPriceSummary,
  listPlanDetailPrices,
  planUpdateWithAddedPrice,
  planUpdateWithDetails,
  planUpdateWithEditedPrice,
  planUpdateWithoutPrice,
} from '../utils/planDetailPrices';

function plan(
  overrides: Partial<OwnerSubscriptionPlan>
): OwnerSubscriptionPlan {
  return {
    id: 'plan',
    name: 'Plan',
    description: '',
    visitDurationMinutes: 60,
    cadenceOptions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    isPublished: true,
    activeSubscriberCount: 0,
    ...overrides,
  };
}

describe('plan detail prices', () => {
  it('keeps a single every-3-months price as that amount and schedule', () => {
    const rows = listPlanDetailPrices(
      plan({
        cadenceOptions: [
          {
            id: 'q',
            intervalUnit: 'month',
            intervalCount: 3,
            priceCents: 15000,
            isDefault: true,
          },
        ],
      })
    );

    expect(rows).toHaveLength(1);
    expect(formatPlanPriceSummary(rows)).toBe('$150/3mo');
  });

  it('lists named prices by schedule, then shows starting at the lowest', () => {
    const rows = listPlanDetailPrices(
      plan({
        priceOptions: [
          {
            id: 'truck',
            name: 'Truck',
            visitDurationMinutes: 120,
            sortOrder: 1,
            prices: [
              {
                id: 'truck-2wk',
                intervalUnit: 'week',
                intervalCount: 2,
                priceCents: 10000,
              },
            ],
          },
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
              {
                id: 'small-2wk',
                intervalUnit: 'week',
                intervalCount: 2,
                priceCents: 6000,
              },
            ],
          },
        ],
      })
    );

    expect(rows.map(row => row.id)).toEqual([
      'small-2wk',
      'truck-2wk',
      'small-month',
    ]);
    expect(formatPlanPriceSummary(rows)).toBe('3 prices · From $60');
  });

  it('drops one named price and keeps the other option', () => {
    const next = planUpdateWithoutPrice(
      plan({
        name: 'Multiple Prices',
        description: 'Care by size.',
        priceOptions: [
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
              {
                id: 'small-2wk',
                intervalUnit: 'week',
                intervalCount: 2,
                priceCents: 6000,
              },
            ],
          },
          {
            id: 'truck',
            name: 'Truck',
            visitDurationMinutes: 120,
            sortOrder: 1,
            prices: [
              {
                id: 'truck-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 15000,
              },
            ],
          },
        ],
      }),
      'truck-month'
    );

    expect(next?.priceOptions.map(option => option.name)).toEqual([
      'Small Car',
    ]);
    expect(next?.priceOptions[0]?.prices).toHaveLength(2);
    expect(next?.cadenceOptions).toEqual([]);
  });

  it('keeps every price when only the name and description change', () => {
    const next = planUpdateWithDetails(
      plan({
        name: 'Old name',
        description: '',
        priceOptions: [
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
            ],
          },
        ],
      }),
      { name: 'New name', description: 'Weekly care.' }
    );

    expect(next?.name).toBe('New name');
    expect(next?.description).toBe('Weekly care.');
    expect(next?.priceOptions[0]?.prices[0]?.priceCents).toBe(10000);
  });

  it('adds a schedule onto an existing named option', () => {
    const next = planUpdateWithAddedPrice(
      plan({
        priceOptions: [
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
            ],
          },
        ],
      }),
      {
        name: 'small car',
        visitDurationMinutes: 90,
        intervalUnit: 'week',
        intervalCount: 2,
        priceCents: 6000,
      }
    );

    expect(next.ok).toBe(true);
    if (!next.ok) return;
    expect(next.value.priceOptions).toHaveLength(1);
    expect(next.value.priceOptions[0]?.visitDurationMinutes).toBe(90);
    expect(next.value.priceOptions[0]?.prices).toEqual([
      { intervalUnit: 'month', intervalCount: 1, priceCents: 10000 },
      { intervalUnit: 'week', intervalCount: 2, priceCents: 6000 },
    ]);
  });

  it('updates the amount on one named price and leaves the other', () => {
    const next = planUpdateWithEditedPrice(
      plan({
        priceOptions: [
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
              {
                id: 'small-2wk',
                intervalUnit: 'week',
                intervalCount: 2,
                priceCents: 6000,
              },
            ],
          },
        ],
      }),
      'small-month',
      {
        name: 'Small Car',
        visitDurationMinutes: 60,
        intervalUnit: 'month',
        intervalCount: 1,
        priceCents: 12500,
      }
    );

    expect(next.ok).toBe(true);
    if (!next.ok) return;
    expect(next.value.priceOptions[0]?.prices).toEqual([
      { intervalUnit: 'week', intervalCount: 2, priceCents: 6000 },
      { intervalUnit: 'month', intervalCount: 1, priceCents: 12500 },
    ]);
  });

  it('rejects editing a price onto a schedule that option already has', () => {
    const next = planUpdateWithEditedPrice(
      plan({
        priceOptions: [
          {
            id: 'small',
            name: 'Small Car',
            visitDurationMinutes: 60,
            sortOrder: 0,
            prices: [
              {
                id: 'small-month',
                intervalUnit: 'month',
                intervalCount: 1,
                priceCents: 10000,
              },
              {
                id: 'small-2wk',
                intervalUnit: 'week',
                intervalCount: 2,
                priceCents: 6000,
              },
            ],
          },
        ],
      }),
      'small-2wk',
      {
        name: 'Small Car',
        visitDurationMinutes: 60,
        intervalUnit: 'month',
        intervalCount: 1,
        priceCents: 6000,
      }
    );

    expect(next.ok).toBe(false);
  });

  it('rejects a schedule the plan already has', () => {
    const next = planUpdateWithAddedPrice(
      plan({
        cadenceOptions: [
          {
            id: 'monthly',
            intervalUnit: 'month',
            intervalCount: 1,
            priceCents: 10000,
          },
        ],
      }),
      {
        intervalUnit: 'month',
        intervalCount: 1,
        priceCents: 12000,
      }
    );

    expect(next.ok).toBe(false);
  });

  it('refuses to remove the only price', () => {
    expect(
      planUpdateWithoutPrice(
        plan({
          cadenceOptions: [
            {
              id: 'only',
              intervalUnit: 'month',
              intervalCount: 3,
              priceCents: 15000,
            },
          ],
        }),
        'only'
      )
    ).toBeNull();
  });
});
