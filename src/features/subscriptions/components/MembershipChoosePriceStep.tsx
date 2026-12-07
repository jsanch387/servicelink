'use client';

import type { PublicBookingFlowLocale } from '@/constants/routes';
import { formatDurationMinutes } from '@/features/availability/booking/utils/formatDuration';
import { publicBookingUi } from '@/libs/i18n/publicBookingUi';
import React, { useMemo } from 'react';
import { OWNER_CADENCE_PRESETS } from '../types/ownerSubscriptionPlan';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';
import {
  formatCadenceOptionLabel,
  formatCadencePriceSuffix,
  formatSubscriptionPriceCents,
} from '../utils/formatSubscriptionPrice';

function cadenceRank(option: SubscriptionCadenceOption): number {
  const index = OWNER_CADENCE_PRESETS.findIndex(
    preset =>
      preset.intervalUnit === option.intervalUnit &&
      preset.intervalCount === option.intervalCount
  );
  return index === -1 ? 100 : index;
}

export function sortSubscribePrices(
  prices: SubscriptionCadenceOption[]
): SubscriptionCadenceOption[] {
  return [...prices].sort((a, b) => {
    const cadence = cadenceRank(a) - cadenceRank(b);
    if (cadence !== 0) return cadence;
    const name = (a.optionName ?? '').localeCompare(b.optionName ?? '');
    if (name !== 0) return name;
    return a.priceCents - b.priceCents;
  });
}

interface MembershipChoosePriceStepProps {
  prices: SubscriptionCadenceOption[];
  selectedPriceId: string;
  planVisitMinutes: number;
  bookingFlowLocale?: PublicBookingFlowLocale;
  onSelect: (priceId: string) => void;
}

export const MembershipChoosePriceStep: React.FC<
  MembershipChoosePriceStepProps
> = ({
  prices,
  selectedPriceId,
  planVisitMinutes,
  bookingFlowLocale = 'en',
  onSelect,
}) => {
  const ui = publicBookingUi(bookingFlowLocale);
  const ordered = useMemo(() => sortSubscribePrices(prices), [prices]);
  const durationsVary = useMemo(() => {
    const minutes = new Set(
      ordered.map(price => price.visitDurationMinutes ?? planVisitMinutes)
    );
    return minutes.size > 1;
  }, [ordered, planVisitMinutes]);

  return (
    <div
      role="radiogroup"
      aria-label={ui.subscriptions.choosePriceTitle}
      className="space-y-3"
    >
      {ordered.map(price => {
        const selected = price.id === selectedPriceId;
        const cadence = formatCadenceOptionLabel(price, bookingFlowLocale);
        const title = price.optionName?.trim() || cadence;
        const minutes = price.visitDurationMinutes ?? planVisitMinutes;
        const detail = [
          price.optionName?.trim() ? cadence : '',
          durationsVary && minutes > 0
            ? formatDurationMinutes(minutes, bookingFlowLocale)
            : '',
        ]
          .filter(Boolean)
          .join(' · ');
        const amount = formatSubscriptionPriceCents(
          price.priceCents,
          bookingFlowLocale
        );
        const suffix = formatCadencePriceSuffix(price, bookingFlowLocale);

        return (
          <button
            key={price.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onSelect(price.id)}
            className={`flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border px-4 py-4 text-left transition-colors sm:px-5 ${
              selected
                ? 'border-white/40 bg-white/[0.06]'
                : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.05]'
            }`}
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">
                {title}
              </span>
              {detail ? (
                <span className="mt-0.5 block text-sm text-white/60">
                  {detail}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-sm font-medium tabular-nums text-white">
              {amount}
              <span className="font-medium text-white/60">{suffix}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
