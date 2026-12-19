import { GlassCard } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import { ChevronRightIcon, CodeBracketIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import React from 'react';

export const SettingsAddToWebsiteSection: React.FC = () => {
  return (
    <section className="w-full min-w-0 space-y-2">
      <h2 className="text-base font-semibold text-white">Website booking</h2>
      <GlassCard
        padding="none"
        rounded="rounded-2xl"
        className="w-full min-w-0"
      >
        <Link
          href={ROUTES.DASHBOARD.SETTINGS_WEBSITE}
          className="flex w-full min-w-0 cursor-pointer items-center gap-3 p-4 text-left transition-colors hover:bg-white/[0.04]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.04] text-white/80">
            <CodeBracketIcon className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-white">
              Website booking
            </span>
            <span className="mt-0.5 block text-sm text-white/60">
              Add ServiceLink booking to your website
            </span>
          </span>
          <ChevronRightIcon
            className="h-4 w-4 shrink-0 text-white/35"
            aria-hidden
          />
        </Link>
      </GlassCard>
    </section>
  );
};
