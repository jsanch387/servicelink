import { SettingsContent } from '@/features/settings';
import { loadSettingsPageData } from '@/features/settings/server/loadSettingsPageData';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    checkout?: string;
    team?: string;
    email_notice?: string;
    email_updated?: string;
    tab?: string;
  }>;
}) {
  const params = await searchParams;
  const checkoutSuccess = params?.checkout === 'success';
  const emailNotice =
    params?.email_notice === 'updated' || params?.email_notice === 'error'
      ? params.email_notice
      : params?.email_updated === '1'
        ? ('updated' as const)
        : null;

  try {
    const { businessProfile, settingsData } = await loadSettingsPageData({
      teamConfirmed: params?.team === 'confirmed',
      redirectTeamTab: params?.tab === 'team',
    });

    return (
      <SettingsContent
        businessProfile={businessProfile}
        settingsData={settingsData}
        checkoutSuccess={checkoutSuccess}
        emailNotice={emailNotice}
      />
    );
  } catch {
    redirect('/dashboard');
  }
}
