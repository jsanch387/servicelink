'use client';

import type { PlanId } from '@/features/pricing';
import type {
  BillingInterval,
  PlatformBillingAction,
} from '@/features/pricing/types';
import { SettingsBackLink } from './SettingsBackLink';
import { SettingsBillingSection } from './SettingsBillingSection';
import { SettingsPageShell } from './SettingsPageShell';

export function SettingsBillingPage({
  planId,
  subscriptionStatus,
  subscriptionCurrentPeriodEnd,
  subscriptionCancelAtPeriodEnd,
  subscriptionMonthlyPrice,
  subscriptionBillingInterval,
  billingAction,
  stripeCustomerId,
  isTeamPlan,
}: {
  planId: PlanId;
  subscriptionStatus: string | null;
  subscriptionCurrentPeriodEnd: string | null;
  subscriptionCancelAtPeriodEnd: boolean;
  subscriptionMonthlyPrice: string | null;
  subscriptionBillingInterval: BillingInterval | null;
  billingAction: PlatformBillingAction;
  stripeCustomerId: string | null;
  isTeamPlan: boolean;
}) {
  return (
    <SettingsPageShell>
      <div>
        <SettingsBackLink />
        <SettingsBillingSection
          planId={planId}
          subscriptionStatus={subscriptionStatus}
          subscriptionCurrentPeriodEnd={subscriptionCurrentPeriodEnd}
          subscriptionCancelAtPeriodEnd={subscriptionCancelAtPeriodEnd}
          subscriptionMonthlyPrice={subscriptionMonthlyPrice}
          subscriptionBillingInterval={subscriptionBillingInterval}
          billingAction={billingAction}
          stripeCustomerId={stripeCustomerId}
          isTeamPlan={isTeamPlan}
          hideHeading
        />
      </div>
    </SettingsPageShell>
  );
}
