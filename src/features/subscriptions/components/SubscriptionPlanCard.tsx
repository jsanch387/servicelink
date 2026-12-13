'use client';

import { Button, GlassCard } from '@/components/shared';
import type { PublicBookingFlowLocale } from '@/constants/routes';
import { useServiceDescriptionClamp } from '@/features/business-profile/hooks/useServiceDescriptionClamp';
import { SERVICE_CARD_DESCRIPTION_CLAMP_CLASS } from '@/features/business-profile/utils/serviceDescriptionDisplay';
import { publicBookingUi } from '@/libs/i18n/publicBookingUi';
import React, { useMemo, useState } from 'react';
import type { CustomerSubscriptionPlan } from '../types/customerSubscriptionPlan';
import {
  formatCadencePriceSuffix,
  formatSubscriptionPriceCents,
  lowestPlanPrice,
} from '../utils/formatSubscriptionPrice';
import { planDescriptionForDisplay } from '../utils/planDescription';

interface SubscriptionPlanCardProps {
  plan: CustomerSubscriptionPlan;
  bookingFlowLocale?: PublicBookingFlowLocale;
  /** Opens the subscribe flow. The price is chosen there. */
  onSubscribe?: (planId: string) => void;
  /** Owner preview (e.g. plan-ready screen) — hide subscribe CTA. */
  preview?: boolean;
}

export const SubscriptionPlanCard: React.FC<SubscriptionPlanCardProps> = ({
  plan,
  bookingFlowLocale = 'en',
  onSubscribe,
  preview = false,
}) => {
  const ui = publicBookingUi(bookingFlowLocale);
  const lowestOption = useMemo(
    () => lowestPlanPrice(plan.cadenceOptions) ?? undefined,
    [plan.cadenceOptions]
  );
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  const description = planDescriptionForDisplay(plan.description);
  const { ref: descriptionClampRef, isTruncatable } =
    useServiceDescriptionClamp(description, isDescriptionExpanded);
  const showDescriptionToggle = isTruncatable || isDescriptionExpanded;

  const multiple = plan.cadenceOptions.length > 1;
  const pricedOption = multiple
    ? lowestOption
    : (plan.cadenceOptions[0] ?? lowestOption);
  const showStartingAt = multiple && Boolean(pricedOption);

  const price = pricedOption
    ? formatSubscriptionPriceCents(pricedOption.priceCents, bookingFlowLocale)
    : ui.subscriptions.contactForPrice;
  const priceSuffix =
    pricedOption && !showStartingAt
      ? formatCadencePriceSuffix(pricedOption, bookingFlowLocale)
      : '';

  return (
    <GlassCard
      blurColor="bg-zinc-500"
      rounded="rounded-2xl"
      padding="none"
      className={
        plan.isPopular
          ? 'border-white/20 bg-white/[0.045] transition-colors duration-200 hover:border-white/28 hover:bg-white/[0.055]'
          : 'transition-colors duration-200 hover:border-white/14 hover:bg-white/[0.045]'
      }
    >
      <div className="flex h-full flex-col p-5 sm:p-6">
        <div
          className={`flex justify-between gap-3 ${
            showStartingAt ? 'items-center' : 'items-start'
          } ${
            description.trim() || plan.isPopular
              ? 'mb-4'
              : preview
                ? ''
                : 'mb-5'
          }`}
        >
          <div className="min-w-0 flex-1 pr-1">
            <h3 className="m-0 text-base font-semibold tracking-tight break-words text-white sm:text-lg">
              {plan.name}
            </h3>
            {plan.isPopular ? (
              <span className="mt-1.5 inline-flex rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                {ui.subscriptions.popularBadge}
              </span>
            ) : null}
          </div>
          <div
            className={`flex shrink-0 tabular-nums ${
              showStartingAt
                ? 'flex-col items-end gap-0.5'
                : 'items-baseline gap-1.5'
            }`}
          >
            {showStartingAt ? (
              <span className="text-xs font-medium leading-none text-zinc-500">
                {ui.serviceCard.startingAt}
              </span>
            ) : null}
            <span
              className={`font-semibold tracking-tight text-white ${
                showStartingAt
                  ? 'text-xl leading-none'
                  : 'text-2xl sm:text-[1.75rem]'
              }`}
            >
              {price}
            </span>
            {priceSuffix ? (
              <span className="text-sm font-medium text-zinc-500">
                {priceSuffix}
              </span>
            ) : null}
          </div>
        </div>

        {description.trim() ? (
          <div className={preview ? '' : 'mb-3'}>
            <div
              ref={descriptionClampRef}
              className={`whitespace-pre-wrap text-sm leading-relaxed text-zinc-500 ${
                isDescriptionExpanded
                  ? ''
                  : SERVICE_CARD_DESCRIPTION_CLAMP_CLASS
              }`.trim()}
            >
              {description}
            </div>
            {showDescriptionToggle ? (
              <button
                type="button"
                onClick={() => setIsDescriptionExpanded(prev => !prev)}
                className="mt-2 inline-flex cursor-pointer touch-manipulation text-sm font-medium text-white transition-colors hover:text-zinc-200 active:text-zinc-200"
                aria-expanded={isDescriptionExpanded}
              >
                {isDescriptionExpanded
                  ? ui.serviceCard.seeLess
                  : ui.serviceCard.seeMore}
              </button>
            ) : null}
          </div>
        ) : null}

        {preview ? null : (
          <div className="mt-auto pt-1">
            <Button
              type="button"
              variant="primary"
              size="sm"
              fullWidth
              disabled={!pricedOption}
              onClick={() => {
                if (!pricedOption) return;
                onSubscribe?.(plan.id);
              }}
            >
              {ui.subscriptions.subscribeCta}
            </Button>
          </div>
        )}
      </div>
    </GlassCard>
  );
};
