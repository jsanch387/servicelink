'use client';

import { ROUTES } from '@/constants/routes';
import Link from 'next/link';
import React from 'react';
import { OwnerSubscriptionCrumbs } from './OwnerSubscriptionCrumbs';
import { OwnerSubscriptionsSubscribers } from './OwnerSubscriptionsSubscribers';

interface OwnerPlanSubscribersPreviewProps {
  planId: string;
  planName: string;
}

export const OwnerPlanSubscribersPreview: React.FC<
  OwnerPlanSubscribersPreviewProps
> = ({ planId, planName }) => {
  return (
    <main className="min-h-screen w-full flex-1 overflow-x-hidden overflow-y-auto bg-[var(--dashboard-bg)] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        <OwnerSubscriptionCrumbs
          items={[
            {
              label: 'Subscriptions',
              href: ROUTES.DASHBOARD.SUBSCRIPTIONS,
            },
            {
              label: planName,
              href: ROUTES.DASHBOARD.SUBSCRIPTIONS_DETAIL(planId),
            },
            { label: 'Subscribers' },
          ]}
        />

        <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Subscribers
            </h1>
          </div>
          <Link
            href={ROUTES.DASHBOARD.SUBSCRIPTIONS_SUBSCRIBERS}
            className="cursor-pointer text-sm font-medium text-zinc-400 transition-colors hover:text-white"
          >
            All subscribers
          </Link>
        </header>

        <OwnerSubscriptionsSubscribers planIdFilter={planId} hidePlanName />
      </div>
    </main>
  );
};
