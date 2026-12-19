import { SettingsBillingPage } from '@/features/settings/components/SettingsBillingPage';
import { loadSettingsPageData } from '@/features/settings/server/loadSettingsPageData';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function SettingsBillingRoute() {
  try {
    const { settingsData } = await loadSettingsPageData();
    return (
      <SettingsBillingPage
        planId={settingsData.planId ?? 'free'}
        subscriptionStatus={settingsData.subscriptionStatus ?? null}
        subscriptionCurrentPeriodEnd={
          settingsData.subscriptionCurrentPeriodEnd ?? null
        }
        subscriptionCancelAtPeriodEnd={
          settingsData.subscriptionCancelAtPeriodEnd === true
        }
        subscriptionMonthlyPrice={settingsData.subscriptionMonthlyPrice ?? null}
        subscriptionBillingInterval={
          settingsData.subscriptionBillingInterval ?? null
        }
        billingAction={settingsData.billingAction ?? 'checkout'}
        stripeCustomerId={settingsData.stripeCustomerId ?? null}
        isTeamPlan={settingsData.isTeamPlan === true}
      />
    );
  } catch {
    redirect('/dashboard');
  }
}
