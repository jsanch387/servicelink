'use client';

import { SettingsAddToWebsiteSection } from '@/features/website-embed';
import { SettingsBackLink } from './SettingsBackLink';
import { SettingsPageShell } from './SettingsPageShell';
import { SettingsYourLinkSection } from './SettingsYourLinkSection';

export function SettingsBookingPage({
  businessProfileId,
  hasSlug,
  existingSlug,
  existingFullLink,
}: {
  businessProfileId: string;
  hasSlug: boolean;
  existingSlug?: string;
  existingFullLink?: string;
}) {
  return (
    <SettingsPageShell>
      <div>
        <SettingsBackLink />
        <SettingsYourLinkSection
          businessProfileId={businessProfileId}
          hasSlug={hasSlug}
          existingSlug={existingSlug}
          existingFullLink={existingFullLink}
        />
      </div>
      <SettingsAddToWebsiteSection />
    </SettingsPageShell>
  );
}
