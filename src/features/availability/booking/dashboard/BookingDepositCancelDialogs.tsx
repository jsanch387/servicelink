'use client';

import { Button } from '@/components/shared';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { ReactNode } from 'react';

interface BookingDepositCancelDialogsProps {
  amountLabel: string;
  showChoice: boolean;
  showRefundConfirm: boolean;
  isUpdating?: boolean;
  error?: string | null;
  onClose: () => void;
  onBack: () => void;
  onChooseRefund: () => void;
  onKeepDeposit: () => void;
  onConfirmRefund: () => void;
}

export function BookingDepositCancelDialogs({
  amountLabel,
  showChoice,
  showRefundConfirm,
  isUpdating = false,
  error = null,
  onClose,
  onBack,
  onChooseRefund,
  onKeepDeposit,
  onConfirmRefund,
}: BookingDepositCancelDialogsProps) {
  if (showRefundConfirm) {
    return (
      <DepositCancelDialog
        title="Refund deposit?"
        titleId="refund-deposit-dialog-title"
        descId="refund-deposit-dialog-desc"
        description={`This refunds ${amountLabel} to the customer and cancels the appointment.`}
        error={error}
        closeDisabled={isUpdating}
        onClose={onClose}
      >
        <div className="flex gap-3">
          <Button
            variant="secondary"
            fullWidth
            disabled={isUpdating}
            onClick={onBack}
          >
            Back
          </Button>
          <Button
            variant="danger"
            fullWidth
            loading={isUpdating}
            disabled={isUpdating}
            onClick={onConfirmRefund}
          >
            {isUpdating ? 'Refunding' : 'Refund and cancel'}
          </Button>
        </div>
      </DepositCancelDialog>
    );
  }

  if (!showChoice) return null;

  return (
    <DepositCancelDialog
      title="Cancel booking?"
      titleId="deposit-cancel-dialog-title"
      descId="deposit-cancel-dialog-desc"
      description={`A ${amountLabel} deposit is on this visit. Refund it, or keep it and cancel.`}
      error={error}
      closeDisabled={isUpdating}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <Button
          variant="secondary"
          fullWidth
          disabled={isUpdating}
          onClick={onChooseRefund}
        >
          Refund {amountLabel}
        </Button>
        <Button
          variant="danger"
          fullWidth
          disabled={isUpdating}
          onClick={onKeepDeposit}
        >
          {isUpdating ? 'Cancelling…' : 'Keep deposit and cancel'}
        </Button>
      </div>
    </DepositCancelDialog>
  );
}

function DepositCancelDialog({
  title,
  titleId,
  descId,
  description,
  error,
  closeDisabled,
  onClose,
  children,
}: {
  title: string;
  titleId: string;
  descId: string;
  description: string;
  error: string | null;
  closeDisabled: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#1c1c1e] p-6 shadow-xl"
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={closeDisabled}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <XMarkIcon className="h-4 w-4" aria-hidden />
        </button>
        <h3 id={titleId} className="mb-2 pr-8 text-lg font-bold text-white">
          {title}
        </h3>
        <p id={descId} className="mb-6 text-sm text-gray-400">
          {description}
        </p>
        {error ? (
          <p className="mb-4 text-sm text-rose-400" role="alert">
            {error}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
