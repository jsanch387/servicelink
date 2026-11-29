'use client';

import { Button, Input, Modal, MoneyInput } from '@/components/shared';
import {
  setOwnerTestGuide,
  useOwnerTestGuidePhase,
} from '@/features/onboarding-v3/ownerTestGuide';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useEffect, useRef, useState, type FocusEvent } from 'react';
import type { AvailabilityBookingDisplay } from './types';
import {
  resolveCompleteAmountDueCents,
  resolveCompleteCurrency,
} from './utils/resolveCompleteAmountDue';
import {
  draftWebCompleteLine,
  resolveWebCompleteCollection,
  type WebCompleteSessionLine,
} from './utils/resolveWebCompleteCollection';
import {
  WEB_COMPLETE_PAYMENT_METHOD_OPTIONS,
  type WebCompletePaymentMethod,
} from './utils/webCompletePaymentMethods';

const ADJUSTMENT_OPTIONS = [
  { id: 'fee', label: 'Fee' },
  { id: 'discount', label: 'Discount' },
  { id: 'tip', label: 'Tip' },
] as const;

type AdjustmentKind = (typeof ADJUSTMENT_OPTIONS)[number]['id'];

const ADJUSTMENT_HINT: Record<AdjustmentKind, string> = {
  fee: 'Adds to the amount due.',
  discount: 'Subtracts from the amount due.',
  tip: 'Extra. Not part of the total.',
};

const NAME_PLACEHOLDER: Record<Exclude<AdjustmentKind, 'tip'>, string> = {
  fee: 'Pet hair',
  discount: 'Loyalty',
};

interface CompleteSheetLine extends WebCompleteSessionLine {
  id: string;
}

export interface CompleteAppointmentConfirmArgs {
  sessionFees?: {
    kind: 'fee' | 'discount';
    label: string;
    amountCents: number;
  }[];
  tipCents?: number;
  sessionPayment?: {
    method: WebCompletePaymentMethod;
    amountCents: number;
  };
}

export interface CompleteAppointmentModalProps {
  isOpen: boolean;
  booking: AvailabilityBookingDisplay;
  isUpdating?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (args: CompleteAppointmentConfirmArgs) => void | Promise<void>;
}

function keepFieldVisible(event: FocusEvent) {
  const field = event.target;
  if (!(field instanceof HTMLElement)) return;
  if (typeof field.scrollIntoView !== 'function') return;
  window.setTimeout(() => {
    field.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, 280);
}

function formatCurrencyAmount(cents: number, currency: string): string {
  const normalized = (currency || 'usd').toUpperCase();
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: normalized,
  }).format(Math.max(0, cents) / 100);
}

export function CompleteAppointmentModal({
  isOpen,
  booking,
  isUpdating = false,
  error = null,
  onClose,
  onConfirm,
}: CompleteAppointmentModalProps) {
  const guideComplete =
    useOwnerTestGuidePhase() === 'complete' ||
    (booking.isTest === true && booking.status === 'confirmed');
  const amountDueCents = resolveCompleteAmountDueCents(booking);
  const currency = resolveCompleteCurrency(booking);

  const [method, setMethod] = useState<WebCompletePaymentMethod | null>(null);
  const [kind, setKind] = useState<AdjustmentKind | null>(null);
  const [lines, setLines] = useState<CompleteSheetLine[]>([]);
  const [tipCents, setTipCents] = useState(0);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftAmount, setDraftAmount] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const lineSeq = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    setMethod(null);
    setKind(null);
    setLines([]);
    setTipCents(0);
    setDraftLabel('');
    setDraftAmount('');
    setDraftError(null);
  }, [isOpen, booking.id]);

  const collection = resolveWebCompleteCollection({
    balanceCents: amountDueCents,
    lines,
    tipCents,
  });
  const hasJobAdjustment =
    collection.feeCents > 0 || collection.discountCents > 0;
  const needsCollection = collection.collectCents > 0;
  const showAlreadyPaid =
    amountDueCents === 0 &&
    collection.feeCents === 0 &&
    collection.discountCents === 0;
  const canConfirm =
    collection.error == null && (!needsCollection || method != null);

  const handleAdd = () => {
    if (isUpdating || kind == null) return;
    const draft = draftWebCompleteLine({
      kind,
      label: draftLabel,
      amountRaw: draftAmount,
      balanceCents: amountDueCents,
      lines,
    });
    if ('error' in draft) {
      setDraftError(draft.error);
      return;
    }
    if (draft.kind === 'tip') {
      setTipCents(draft.amountCents);
    } else {
      lineSeq.current += 1;
      const added: CompleteSheetLine = {
        id: `line-${lineSeq.current}`,
        kind: draft.kind,
        label: draft.label,
        amountCents: draft.amountCents,
      };
      setLines(current => [...current, added]);
    }
    setDraftLabel('');
    setDraftAmount('');
    setDraftError(null);
  };

  const handleConfirm = () => {
    if (!canConfirm || isUpdating) return;
    if (guideComplete) setOwnerTestGuide(null);

    const sessionFees = lines.map(line => ({
      kind: line.kind,
      label: line.label,
      amountCents: line.amountCents,
    }));

    void onConfirm({
      ...(sessionFees.length > 0 ? { sessionFees } : {}),
      ...(collection.tipCents > 0 ? { tipCents: collection.tipCents } : {}),
      ...(needsCollection && method
        ? {
            sessionPayment: {
              method,
              amountCents: collection.collectCents,
            },
          }
        : {}),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Complete appointment"
      maxWidth="sm"
      fitKeyboard
      panelMaxHeightClass="h-[calc(100dvh-3.5rem)] max-h-[calc(100dvh-3.5rem)] sm:h-auto sm:max-h-[90vh]"
      uniformHorizontalPadding16
      titleClassName="font-bold"
      contentClassName="flex flex-col !pt-4 sm:!pt-5 !pb-0"
      preventClose={isUpdating}
    >
      <div className="flex min-h-full flex-col gap-5">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-5 text-center">
          <p className="text-sm text-white/60">
            {collection.jobDueCents > 0 || hasJobAdjustment
              ? 'Total due'
              : 'Balance'}
          </p>
          <p className="mt-1.5 text-3xl font-semibold tabular-nums text-white">
            {formatCurrencyAmount(collection.jobDueCents, currency)}
          </p>
          {showAlreadyPaid ? (
            <p className="mt-2 text-sm text-emerald-300/90">Already paid</p>
          ) : null}
          {lines.length > 0 || tipCents > 0 ? (
            <ul
              className="mt-4 flex flex-col text-left"
              aria-label="Added to this visit"
            >
              {lines.map(line => (
                <AddedLine
                  key={line.id}
                  name={line.label}
                  amount={`${line.kind === 'discount' ? '−' : '+'}${formatCurrencyAmount(line.amountCents, currency)}`}
                  tone={line.kind === 'discount' ? 'discount' : 'fee'}
                  disabled={isUpdating}
                  onRemove={() =>
                    setLines(current =>
                      current.filter(item => item.id !== line.id)
                    )
                  }
                />
              ))}
              {tipCents > 0 ? (
                <AddedLine
                  name="Tip"
                  amount={formatCurrencyAmount(tipCents, currency)}
                  disabled={isUpdating}
                  onRemove={() => setTipCents(0)}
                />
              ) : null}
            </ul>
          ) : null}
        </div>

        {collection.error ? (
          <p className="text-sm text-rose-400" role="alert">
            {collection.error}
          </p>
        ) : null}

        <div>
          <div
            className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.06] p-1"
            role="tablist"
            aria-label="Add to this visit"
          >
            {ADJUSTMENT_OPTIONS.map(option => {
              const active = kind === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={isUpdating}
                  onClick={() => {
                    setKind(option.id);
                    setDraftLabel('');
                    setDraftAmount('');
                    setDraftError(null);
                  }}
                  className={`min-h-11 cursor-pointer rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition-colors disabled:cursor-not-allowed sm:min-h-0 sm:text-sm ${
                    active
                      ? 'bg-white text-black'
                      : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {kind == null ? null : (
            <>
              <div
                className={`mt-3 scroll-mb-28 ${
                  kind === 'tip'
                    ? ''
                    : 'grid grid-cols-[minmax(0,1fr)_7.75rem] items-start gap-2'
                }`}
                onFocusCapture={keepFieldVisible}
              >
                {kind === 'tip' ? null : (
                  <Input
                    id="complete-line-name"
                    className="min-w-0"
                    label="Name"
                    placeholder={NAME_PLACEHOLDER[kind]}
                    value={draftLabel}
                    onChange={value => {
                      setDraftLabel(value);
                      setDraftError(null);
                    }}
                    maxLength={120}
                    disabled={isUpdating}
                  />
                )}
                <MoneyInput
                  className="min-w-0"
                  label="Amount"
                  aria-label="Amount"
                  value={draftAmount}
                  onChange={value => {
                    setDraftAmount(value);
                    setDraftError(null);
                  }}
                  disabled={isUpdating}
                />
              </div>
              {draftError ? (
                <p className="mt-2 text-sm text-rose-400" role="alert">
                  {draftError}
                </p>
              ) : (
                <p className="mt-2 text-sm text-white/60">
                  {ADJUSTMENT_HINT[kind]}
                </p>
              )}
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="mt-3 sm:h-9 sm:min-h-9 sm:px-3.5"
                fullWidth
                disabled={isUpdating}
                onClick={handleAdd}
              >
                Add
              </Button>
            </>
          )}
        </div>

        {needsCollection ? (
          <div>
            <p className="mb-2 text-sm text-white/60">How was this paid?</p>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.06] p-1"
              role="tablist"
              aria-label="Payment method"
            >
              {WEB_COMPLETE_PAYMENT_METHOD_OPTIONS.map(option => {
                const active = method === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={isUpdating}
                    onClick={() => setMethod(option.id)}
                    className={`min-h-11 cursor-pointer rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition-colors disabled:cursor-not-allowed sm:min-h-0 sm:text-sm ${
                      active
                        ? 'bg-white text-black'
                        : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="text-sm text-rose-400" role="alert">
            {error}
          </p>
        ) : null}

        <div className="sticky bottom-0 z-10 -mx-4 mt-auto grid grid-cols-2 gap-2.5 bg-[#141414] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="sm:h-9 sm:min-h-9 sm:px-3.5"
            fullWidth
            disabled={isUpdating}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="inverse"
            size="md"
            className="sm:h-9 sm:min-h-9 sm:px-3.5"
            fullWidth
            disabled={isUpdating || !canConfirm}
            loading={isUpdating}
            onClick={handleConfirm}
            aria-label={
              isUpdating ? 'Marking appointment complete' : 'Mark as complete'
            }
          >
            Complete
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function AddedLine({
  name,
  amount,
  tone = 'fee',
  disabled,
  onRemove,
}: {
  name: string;
  amount: string;
  tone?: 'fee' | 'discount';
  disabled: boolean;
  onRemove: () => void;
}) {
  const amountClass = tone === 'discount' ? 'text-emerald-300' : 'text-white';

  return (
    <li className="flex h-9 items-center gap-2">
      <p className="min-w-0 flex-1 truncate text-sm text-white/80">{name}</p>
      <p className={`shrink-0 text-sm tabular-nums ${amountClass}`}>{amount}</p>
      <button
        type="button"
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-white/40 transition-colors hover:text-white/70 disabled:cursor-not-allowed"
        aria-label={`Remove ${name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <XMarkIcon className="h-4 w-4" aria-hidden />
      </button>
    </li>
  );
}
