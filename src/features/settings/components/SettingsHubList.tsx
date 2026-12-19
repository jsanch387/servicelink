import { GlassCard } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import { AFFILIATE_PORTAL_URL } from '@/features/affiliates/data/affiliateProgramContent';
import {
  ChevronRightIcon,
  CreditCardIcon,
  CurrencyDollarIcon,
  LinkIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import type { ReactNode } from 'react';

function HubRow({
  href,
  external = false,
  icon,
  title,
}: {
  href: string;
  external?: boolean;
  icon: ReactNode;
  title: string;
}) {
  const className =
    'flex w-full min-w-0 cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.04]';
  const body = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.04] text-white/80">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-[15px] font-medium text-white">
        {title}
      </span>
      <ChevronRightIcon
        className="h-4 w-4 shrink-0 text-white/35"
        aria-hidden
      />
    </>
  );

  if (external) {
    return (
      <a href={href} className={className}>
        {body}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  );
}

export function SettingsHubList() {
  return (
    <GlassCard padding="none" rounded="rounded-2xl" className="w-full min-w-0">
      <nav aria-label="Settings">
        <HubRow
          href={ROUTES.DASHBOARD.SETTINGS_ACCOUNT}
          icon={<UserIcon className="h-4 w-4" aria-hidden />}
          title="Account"
        />
        <div className="h-px bg-white/[0.08]" />
        <HubRow
          href={ROUTES.DASHBOARD.SETTINGS_BOOKING}
          icon={<LinkIcon className="h-4 w-4" aria-hidden />}
          title="Booking page"
        />
        <div className="h-px bg-white/[0.08]" />
        <HubRow
          href={ROUTES.DASHBOARD.SETTINGS_BILLING}
          icon={<CreditCardIcon className="h-4 w-4" aria-hidden />}
          title="Plan and billing"
        />
        <div className="h-px bg-white/[0.08]" />
        <HubRow
          href={AFFILIATE_PORTAL_URL}
          external
          icon={<CurrencyDollarIcon className="h-4 w-4" aria-hidden />}
          title="Earn with us"
        />
      </nav>
    </GlassCard>
  );
}
