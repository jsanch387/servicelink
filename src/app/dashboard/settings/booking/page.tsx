import { SettingsBookingPage } from '@/features/settings/components/SettingsBookingPage';
import { loadSettingsPageData } from '@/features/settings/server/loadSettingsPageData';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function SettingsBookingRoute() {
  try {
    const { businessProfile, settingsData } = await loadSettingsPageData();
    return (
      <SettingsBookingPage
        businessProfileId={businessProfile.id}
        hasSlug={settingsData.slugData?.hasSlug || false}
        existingSlug={settingsData.slugData?.slug}
        existingFullLink={settingsData.slugData?.fullLink}
      />
    );
  } catch {
    redirect('/dashboard');
  }
}
