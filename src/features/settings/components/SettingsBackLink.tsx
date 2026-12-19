import { ROUTES } from '@/constants/routes';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';

export function SettingsBackLink({
  href = ROUTES.DASHBOARD.SETTINGS,
  label = 'Settings',
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="mb-6 inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-white/60 transition-colors hover:text-white"
    >
      <ChevronLeftIcon className="h-4 w-4" aria-hidden />
      {label}
    </Link>
  );
}
