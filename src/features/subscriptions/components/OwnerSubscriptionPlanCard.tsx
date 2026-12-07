'use client';

import { GlassCard } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import React from 'react';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import {
  collectPlanPrices,
  formatCadencePriceSuffix,
  formatSubscriptionPriceCents,
  lowestPlanPrice,
} from '../utils/formatSubscriptionPrice';

interface OwnerSubscriptionPlanCardProps {
  plan: OwnerSubscriptionPlan;
  subscriberCount: number;
}

export const OwnerSubscriptionPlanCard: React.FC<
  OwnerSubscriptionPlanCardProps
> = ({ plan, subscriberCount }) => {
  const prices = collectPlanPrices(plan);
  const shown = lowestPlanPrice(prices);
  const multiple = prices.length > 1;
  const price = shown ? formatSubscriptionPriceCents(shown.priceCents) : '—';
  const priceSuffix = shown && !multiple ? formatCadencePriceSuffix(shown) : '';
  return (
    <GlassCard
      rounded="rounded-2xl"
      padding="none"
      className="!h-auto transition-colors hover:border-white/16"
    >
      <Link
        href={ROUTES.DASHBOARD.SUBSCRIPTIONS_DETAIL(plan.id)}
        className="group flex w-full cursor-pointer flex-col gap-3 p-5 text-left sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="m-0 min-w-0 flex-1 pr-1 text-[15px] font-semibold tracking-tight break-words text-white sm:text-base">
            {plan.name}
          </h3>
          {multiple ? (
            <div className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
              <span className="text-xs font-medium leading-none text-zinc-500">
                Starting at
              </span>
              <span className="text-xl font-semibold leading-none tracking-tight text-white">
                {price}
              </span>
            </div>
          ) : (
            <div className="flex shrink-0 items-baseline gap-1 tabular-nums">
              <span className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                {price}
              </span>
              {priceSuffix ? (
                <span className="text-sm font-medium text-zinc-500">
                  {priceSuffix}
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-3">
          <p className="m-0 text-sm text-zinc-500">
            {subscriberCount === 0
              ? 'No subscribers yet'
              : subscriberCount === 1
                ? '1 subscriber'
                : `${subscriberCount} subscribers`}
          </p>
          <ChevronRightIcon
            className="h-5 w-5 shrink-0 text-zinc-600 transition-colors group-hover:text-zinc-300"
            aria-hidden
          />
        </div>
      </Link>
    </GlassCard>
  );
};
