import { describe, expect, it } from 'vitest';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';
import {
  collectPlanPrices,
  formatCadencePriceSuffix,
  lowestPlanPrice,
} from '../utils/formatSubscriptionPrice';

function price(
  overrides: Partial<SubscriptionCadenceOption> &
    Pick<SubscriptionCadenceOption, 'id' | 'priceCents'>
): SubscriptionCadenceOption {
  return {
    intervalUnit: 'month',
    intervalCount: 1,
    isDefault: false,
    ...overrides,
  };
}

describe('plan card prices', () => {
  it('keeps a single every-3-months price as that amount and cadence', () => {
    const only = price({
      id: 'quarterly',
      priceCents: 15000,
      intervalUnit: 'month',
      intervalCount: 3,
      isDefault: true,
    });
    const prices = collectPlanPrices({ cadenceOptions: [only] });

    expect(prices).toHaveLength(1);
    expect(lowestPlanPrice(prices)?.id).toBe('quarterly');
    expect(formatCadencePriceSuffix(only)).toBe('/3mo');
  });

  it('uses the lowest sticker price when a plan has several prices', () => {
    const truckMonthly = price({
      id: 'truck-month',
      priceCents: 15000,
      isDefault: true,
    });
    const smallBiweekly = price({
      id: 'small-2wk',
      priceCents: 6000,
      intervalUnit: 'week',
      intervalCount: 2,
    });
    const prices = collectPlanPrices({
      cadenceOptions: [],
      priceOptions: [
        { prices: [truckMonthly] },
        {
          prices: [
            smallBiweekly,
            price({ id: 'small-month', priceCents: 10000 }),
          ],
        },
      ],
    });

    expect(prices).toHaveLength(3);
    expect(lowestPlanPrice(prices)?.id).toBe('small-2wk');
  });

  it('counts a one-price cadence and named options together', () => {
    const prices = collectPlanPrices({
      cadenceOptions: [price({ id: 'plain', priceCents: 8000 })],
      priceOptions: [{ prices: [price({ id: 'named', priceCents: 5000 })] }],
    });

    expect(prices.map(item => item.id).sort()).toEqual(['named', 'plain']);
    expect(lowestPlanPrice(prices)?.priceCents).toBe(5000);
  });
});
