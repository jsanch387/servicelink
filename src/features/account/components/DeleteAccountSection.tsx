'use client';

import { Button } from '@/components/shared';
import { useAuth } from '@/features/auth';
import { useRouter } from 'next/navigation';
import React, { useCallback, useState } from 'react';
import { ConfirmDeleteAccountModal } from './ConfirmDeleteAccountModal';

export interface DeleteAccountSectionProps {
  /** Auth user's email — used to validate the typed confirmation. */
  accountEmail: string;
  /** When true, renders without the section heading (parent provides group label). */
  embedded?: boolean;
}

/**
 * Settings entry point for permanent account deletion.
 * Opens `ConfirmDeleteAccountModal`; on success signs out and goes home.
 */
export const DeleteAccountSection: React.FC<DeleteAccountSectionProps> = ({
  accountEmail,
  embedded = false,
}) => {
  const router = useRouter();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);

  const handleDeleted = useCallback(async () => {
    try {
      await signOut();
    } catch {
      // ignore — server already deleted the user
    }
    try {
      window.localStorage.removeItem('auth-store');
    } catch {
      // ignore
    }
    router.replace('/');
  }, [router, signOut]);

  return (
    <>
      <ConfirmDeleteAccountModal
        isOpen={open}
        onClose={() => setOpen(false)}
        accountEmail={accountEmail}
        onDeleted={handleDeleted}
      />

      <section className="flex w-full min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {embedded ? null : (
            <h2 className="text-base font-semibold text-white">
              Delete account
            </h2>
          )}
          <p
            className={`text-sm leading-relaxed text-white/60 ${
              embedded ? '' : 'mt-1'
            }`}
          >
            This closes your account for good. Your profile and data will be
            deleted.
          </p>
        </div>
        <Button
          type="button"
          variant="danger"
          size="sm"
          onClick={() => setOpen(true)}
          className="shrink-0 self-start sm:self-center"
        >
          Delete account
        </Button>
      </section>
    </>
  );
};
