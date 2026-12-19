'use client';

import { ROUTES } from '@/constants/routes';
import { isOwnerEmailAllowedForTeamRollout } from '@/features/team/config/teamRolloutAllowlist';
import { CompleteBusinessProfile } from '@/features/business-profile/types/businessProfile';
import { ProWelcomeModal } from '@/features/pricing';
import { useRouter } from 'next/navigation';
import React, { useEffect } from 'react';
import { useSettingsUrlEffects } from '../hooks/useSettingsUrlEffects';
import type { SettingsPageData } from '../types/settingsPageData';
import { SettingsHubList } from './SettingsHubList';
import { SettingsLogoutButton } from './SettingsLogoutButton';
import { SettingsPageShell } from './SettingsPageShell';

export interface SettingsContentProps {
  businessProfile: CompleteBusinessProfile;
  settingsData: SettingsPageData;
  checkoutSuccess?: boolean;
  emailNotice?: 'updated' | 'error' | null;
}

export const SettingsContent: React.FC<SettingsContentProps> = ({
  settingsData,
  checkoutSuccess: checkoutSuccessProp = false,
  emailNotice = null,
}) => {
  const router = useRouter();

  const { showProWelcomeModal, setShowProWelcomeModal } =
    useSettingsUrlEffects(checkoutSuccessProp);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash !== '#team') return;
    if (!isOwnerEmailAllowedForTeamRollout(settingsData.accountEmail)) return;
    router.replace(ROUTES.DASHBOARD.TEAM);
  }, [router, settingsData.accountEmail]);

  useEffect(() => {
    if (!emailNotice) return;
    router.replace(
      `${ROUTES.DASHBOARD.SETTINGS_ACCOUNT}?email_notice=${emailNotice}`
    );
  }, [emailNotice, router]);

  return (
    <SettingsPageShell>
      <ProWelcomeModal
        isOpen={showProWelcomeModal}
        onClose={() => setShowProWelcomeModal(false)}
      />

      <SettingsHubList />
      <SettingsLogoutButton />
    </SettingsPageShell>
  );
};
