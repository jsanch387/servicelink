'use client';

import { ROUTES } from '@/constants/routes';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import type {
  OwnerSubscriptionPlan,
  OwnerSubscriptionsListTab,
} from '../types/ownerSubscriptionPlan';
import { OwnerSubscriptionPlanCard } from './OwnerSubscriptionPlanCard';
import { OwnerSubscriptionsSubscribers } from './OwnerSubscriptionsSubscribers';

interface OwnerSubscriptionsPlanListProps {
  plans: OwnerSubscriptionPlan[];
  /** When false (Pro paused), hide create / catalog writes. */
  catalogWritable?: boolean;
  /** Opens the subscribers list when arriving from a plan. */
  initialTab?: OwnerSubscriptionsListTab;
}

export const OwnerSubscriptionsPlanList: React.FC<
  OwnerSubscriptionsPlanListProps
> = ({ plans, catalogWritable = true, initialTab = 'plans' }) => {
  const router = useRouter();
  const [tab, setTab] = useState<OwnerSubscriptionsListTab>(initialTab);

  const selectTab = (next: OwnerSubscriptionsListTab) => {
    setTab(next);
    router.replace(
      next === 'subscribers'
        ? ROUTES.DASHBOARD.SUBSCRIPTIONS_SUBSCRIBERS
        : ROUTES.DASHBOARD.SUBSCRIPTIONS,
      { scroll: false }
    );
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex w-fit gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] p-1">
        {(
          [
            { id: 'plans', label: 'Plans' },
            { id: 'subscribers', label: 'Subscribers' },
          ] as const
        ).map(item => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'plans' ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            {catalogWritable
              ? `${plans.length} plan${plans.length === 1 ? '' : 's'} on your booking link`
              : `${plans.length} plan${plans.length === 1 ? '' : 's'} · new signups paused`}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
            {plans.map(plan => (
              <OwnerSubscriptionPlanCard
                key={plan.id}
                plan={plan}
                subscriberCount={plan.activeSubscriberCount}
              />
            ))}
          </div>
        </div>
      ) : (
        <OwnerSubscriptionsSubscribers />
      )}
    </div>
  );
};
