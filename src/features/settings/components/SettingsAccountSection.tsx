'use client';

import { Button, GlassCard } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import { ChangeAccountEmailModal } from '@/features/account';
import { useAuth } from '@/features/auth';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';

export type EmailChangeNotice = 'updated' | 'error' | null;

export interface SettingsAccountSectionProps {
  accountEmail?: string;
  signedInWithGoogle?: boolean;
  /** Pending email from Supabase while a change awaits confirmation. */
  pendingEmail?: string | null;
  /** From `?email_notice=` after auth callback. */
  emailNotice?: EmailChangeNotice;
}

export const SettingsAccountSection: React.FC<SettingsAccountSectionProps> = ({
  accountEmail,
  signedInWithGoogle = false,
  pendingEmail: pendingEmailProp = null,
  emailNotice = null,
}) => {
  const router = useRouter();
  const { updateUser } = useAuth();
  const [changeOpen, setChangeOpen] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(
    pendingEmailProp
  );
  const [notice, setNotice] = useState<EmailChangeNotice>(emailNotice);

  useEffect(() => {
    setPendingEmail(pendingEmailProp);
  }, [pendingEmailProp]);

  useEffect(() => {
    if (!emailNotice) return;
    setNotice(emailNotice);
    if (emailNotice === 'updated') {
      setPendingEmail(null);
      if (accountEmail) void updateUser({ email: accountEmail });
    }
    // Clear the query param so refresh doesn't re-show the banner.
    router.replace(ROUTES.DASHBOARD.SETTINGS_ACCOUNT, { scroll: false });

    const el = document.getElementById('settings-account');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [emailNotice, accountEmail, updateUser, router]);

  const handleEmailRequested = useCallback((nextPending: string) => {
    setPendingEmail(nextPending);
    setNotice(null);
  }, []);

  if (!accountEmail) return null;

  return (
    <section id="settings-account" className="w-full min-w-0 space-y-4">
      <ChangeAccountEmailModal
        isOpen={changeOpen}
        onClose={() => setChangeOpen(false)}
        currentEmail={accountEmail}
        signedInWithGoogle={signedInWithGoogle}
        onRequested={handleEmailRequested}
      />

      <h2 className="text-base font-semibold text-white">Email</h2>

      <GlassCard
        padding="none"
        rounded="rounded-2xl"
        className="!h-auto w-full min-w-0 p-4 text-left"
      >
        {notice === 'updated' ? (
          <div
            className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200"
            role="status"
          >
            Your email has been updated.
          </div>
        ) : null}

        {notice === 'error' ? (
          <div
            className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-200 leading-relaxed"
            role="alert"
          >
            We couldn&apos;t confirm that email change. The link may have
            expired — try updating your email again.
          </div>
        ) : null}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0" title={accountEmail}>
            <p className="text-sm text-white/60">Sign-in email</p>
            <p className="mt-1 break-all text-[15px] font-medium text-white">
              {accountEmail}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shrink-0 self-start sm:self-center"
            onClick={() => setChangeOpen(true)}
          >
            Update email
          </Button>
        </div>

        {pendingEmail && notice !== 'updated' ? (
          <div className="mt-3 flex gap-2" role="status">
            <InformationCircleIcon
              className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"
              aria-hidden
            />
            <p className="min-w-0 text-sm leading-snug text-white/60">
              We&apos;ve sent a confirmation email to{' '}
              <span className="font-medium text-white break-all">
                {pendingEmail}
              </span>
              .
            </p>
          </div>
        ) : null}
      </GlassCard>
    </section>
  );
};
