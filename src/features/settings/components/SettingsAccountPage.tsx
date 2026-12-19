'use client';

import type { EmailChangeNotice } from './SettingsAccountSection';
import { SettingsAccountSection } from './SettingsAccountSection';
import { SettingsBackLink } from './SettingsBackLink';
import { SettingsDangerZone } from './SettingsDangerZone';
import { SettingsPageShell } from './SettingsPageShell';

export function SettingsAccountPage({
  accountEmail,
  signedInWithGoogle,
  pendingEmail,
  emailNotice,
}: {
  accountEmail: string;
  signedInWithGoogle: boolean;
  pendingEmail: string | null;
  emailNotice: EmailChangeNotice;
}) {
  return (
    <SettingsPageShell>
      <div>
        <SettingsBackLink />
        <SettingsAccountSection
          accountEmail={accountEmail}
          signedInWithGoogle={signedInWithGoogle}
          pendingEmail={pendingEmail}
          emailNotice={emailNotice}
        />
      </div>
      {accountEmail ? <SettingsDangerZone accountEmail={accountEmail} /> : null}
    </SettingsPageShell>
  );
}
