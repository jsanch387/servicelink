'use client';

import { GlassCard, Switch } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import {
  ownerCreateDepositLockMessage,
  type OwnerCreateDepositLockReason,
} from '@/features/availability/booking/utils/ownerCreateDepositAvailability';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import React from 'react';

export function OwnerDepositReviewCard({
  hint,
  checked,
  lockedReason,
  onCheckedChange,
}: {
  hint: string;
  checked: boolean;
  lockedReason: OwnerCreateDepositLockReason | null;
  onCheckedChange: (require: boolean) => void;
}) {
  const lockMessage = lockedReason
    ? ownerCreateDepositLockMessage(lockedReason)
    : null;

  return (
    <GlassCard
      padding="none"
      rounded="rounded-2xl"
      blurColor="bg-zinc-500"
      showBlur
      className="w-full p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-white">
            Require deposit
          </p>
          {lockMessage ? (
            <p className="mt-0.5 text-xs leading-snug text-zinc-400">
              {lockMessage}{' '}
              <Link
                href={ROUTES.DASHBOARD.PAYMENTS_SETTINGS}
                className="cursor-pointer text-white underline decoration-white/30 underline-offset-2"
              >
                Payments
              </Link>
            </p>
          ) : (
            <p className="mt-0.5 text-xs leading-snug text-zinc-400">{hint}</p>
          )}
        </div>
        {lockMessage ? (
          <LockClosedIcon
            className="h-5 w-5 shrink-0 text-zinc-400"
            aria-hidden
          />
        ) : (
          <Switch
            checked={checked}
            onCheckedChange={onCheckedChange}
            size="sm"
            aria-label="Require deposit"
          />
        )}
      </div>
    </GlassCard>
  );
}
