import { ChevronRightIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import React from 'react';

export interface OwnerSubscriptionCrumb {
  label: string;
  href?: string;
}

/**
 * Path above a subscription screen. The last item is the current page.
 */
export const OwnerSubscriptionCrumbs: React.FC<{
  items: OwnerSubscriptionCrumb[];
}> = ({ items }) => {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li
              key={`${item.label}-${index}`}
              className="flex min-w-0 items-center gap-1.5"
            >
              {index > 0 ? (
                <ChevronRightIcon
                  className="h-3.5 w-3.5 shrink-0 text-zinc-600"
                  aria-hidden
                />
              ) : null}
              {item.href && !current ? (
                <Link
                  href={item.href}
                  className="cursor-pointer truncate text-zinc-400 transition-colors hover:text-white"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className="truncate text-zinc-300"
                  aria-current={current ? 'page' : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
