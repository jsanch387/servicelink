import { SettingsAccountPage } from '@/features/settings/components/SettingsAccountPage';
import { loadSettingsPageData } from '@/features/settings/server/loadSettingsPageData';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function SettingsAccountRoute({
  searchParams,
}: {
  searchParams: Promise<{
    email_notice?: string;
    email_updated?: string;
  }>;
}) {
  const params = await searchParams;
  const emailNotice =
    params?.email_notice === 'updated' || params?.email_notice === 'error'
      ? params.email_notice
      : params?.email_updated === '1'
        ? ('updated' as const)
        : null;

  try {
    const { settingsData } = await loadSettingsPageData();
    return (
      <SettingsAccountPage
        accountEmail={settingsData.accountEmail ?? ''}
        signedInWithGoogle={settingsData.signedInWithGoogle ?? false}
        pendingEmail={settingsData.pendingEmail ?? null}
        emailNotice={emailNotice}
      />
    );
  } catch {
    redirect('/dashboard');
  }
}
