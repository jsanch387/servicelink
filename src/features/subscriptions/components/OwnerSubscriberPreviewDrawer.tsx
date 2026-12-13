'use client';

import { Button, Modal, TextArea, toast } from '@/components/shared';
import {
  API_ROUTES,
  getOwnerCreateAppointmentPath,
  ROUTES,
} from '@/constants/routes';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import { vehicleAssetLabel } from '@/features/customer-management/utils/customerAssetTypes';
import { formatCustomerPhone } from '@/features/customer-management/utils/customerFormatting';
import { EllipsisHorizontalIcon, XMarkIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OwnerSubscriber } from '../types/ownerSubscriptionPlan';
import { formatMembershipAmountCents } from '../utils/formatSubscriptionPrice';
import {
  formatSubscriberBillingDate,
  formatSubscriberBillingDateValue,
  formatSubscriberVisitTime,
  getSubscriberStatusClassName,
  getSubscriberStatusLabel,
} from '../utils/ownerSubscriberDisplay';

interface OwnerSubscriberPreviewDrawerProps {
  subscriber: OwnerSubscriber | null;
  planId: string;
  planName: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (subscriber: OwnerSubscriber) => void;
}

function SummaryRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-2.5">
      <dt className="shrink-0 text-sm text-zinc-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-white">{value}</dd>
    </div>
  );
}

export const OwnerSubscriberPreviewDrawer: React.FC<
  OwnerSubscriberPreviewDrawerProps
> = ({ subscriber, planId, planName, isOpen, onClose, onUpdated }) => {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [shown, setShown] = useState<OwnerSubscriber | null>(subscriber);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [notes, setNotes] = useState('');
  const [notesSaving, setNotesSaving] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    if (!subscriber) return;
    setShown(subscriber);
    setNotes(subscriber.notes?.trim() ?? '');
  }, [subscriber]);

  useEffect(() => {
    if (!isOpen || !subscriber?.id) return;
    let cancelled = false;
    setDetailsLoading(true);
    const load = async () => {
      try {
        const res = await fetch(
          API_ROUTES.MEMBERSHIPS_SUBSCRIBER(subscriber.id),
          { credentials: 'same-origin' }
        );
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          subscriber?: OwnerSubscriber;
        } | null;
        if (cancelled || !res.ok || !json?.success || !json.subscriber) return;
        setShown(json.subscriber);
        setNotes(json.subscriber.notes?.trim() ?? '');
      } catch {
        // The row already on screen stays visible.
      } finally {
        if (!cancelled) setDetailsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, subscriber?.id]);

  useEffect(() => {
    if (!isOpen) {
      setVisible(false);
      setMenuOpen(false);
      setCancelOpen(false);
      const timeout = window.setTimeout(() => setMounted(false), 280);
      return () => window.clearTimeout(timeout);
    }
    setMounted(true);
    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mounted]);

  useEffect(() => {
    if (!isOpen || canceling) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canceling, onClose]);

  const cancelSubscription = async (
    action: 'cancel_at_period_end' | 'cancel_now'
  ) => {
    if (!shown) return;
    setCanceling(true);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_SUBSCRIBER(shown.id), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        subscriber?: OwnerSubscriber;
        alreadyCanceled?: boolean;
      } | null;
      if (!res.ok || !json?.success || !json.subscriber) {
        toast.error(json?.error || 'Could not cancel this subscription.');
        setCanceling(false);
        return;
      }
      const next = {
        ...shown,
        ...json.subscriber,
        address: json.subscriber.address ?? shown.address,
        vehicles: json.subscriber.vehicles ?? shown.vehicles,
        totalSpendCents:
          json.subscriber.totalSpendCents ?? shown.totalSpendCents,
      };
      setShown(next);
      onUpdated(next);
      setCancelOpen(false);
      setCanceling(false);
      toast.success(
        json.alreadyCanceled
          ? 'Subscription already canceled.'
          : action === 'cancel_now'
            ? 'Subscription canceled.'
            : 'Cancels at the end of this period.'
      );
    } catch {
      toast.error('Could not cancel this subscription.');
      setCanceling(false);
    }
  };

  const saveNotes = async () => {
    if (!shown) return;
    setNotesSaving(true);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_SUBSCRIBER(shown.id), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_notes', notes }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        subscriber?: OwnerSubscriber;
      } | null;
      if (!res.ok || !json?.success || !json.subscriber) {
        toast.error(json?.error || 'Could not save notes.');
        setNotesSaving(false);
        return;
      }
      const next = { ...shown, ...json.subscriber, notes };
      setShown(next);
      onUpdated(next);
      setNotesSaving(false);
      toast.success('Notes saved.');
    } catch {
      toast.error('Could not save notes.');
      setNotesSaving(false);
    }
  };

  const sendScheduleLink = async () => {
    if (!shown) return;
    setSendingLink(true);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_SUBSCRIBER(shown.id), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_schedule_link' }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        emailed?: boolean;
        smsed?: boolean;
      } | null;
      if (!res.ok || !json?.success) {
        toast.error(json?.error || 'Could not send the schedule link.');
        setSendingLink(false);
        return;
      }
      const parts = [
        json.emailed ? 'email' : '',
        json.smsed ? 'text' : '',
      ].filter(Boolean);
      toast.success(
        parts.length
          ? `Schedule link sent by ${parts.join(' and ')}.`
          : 'Schedule link sent.'
      );
      setSendingLink(false);
    } catch {
      toast.error('Could not send the schedule link.');
      setSendingLink(false);
    }
  };

  if (!mounted || !shown || typeof document === 'undefined') return null;

  const statusLabel = getSubscriberStatusLabel(
    shown.status,
    shown.cancelAtPeriodEnd
  );
  const statusClassName = getSubscriberStatusClassName(
    shown.status,
    shown.cancelAtPeriodEnd
  );
  const email = shown.email.trim() && shown.email !== '—' ? shown.email : '';
  const phone = shown.phone?.trim() ? formatCustomerPhone(shown.phone) : '';
  const address = shown.address?.trim() ?? '';
  const vehicle =
    (shown.vehicles ?? [])
      .map(item => vehicleAssetLabel(item.year, item.make, item.model))
      .find(label => label.trim()) ?? '';
  const canCancel =
    shown.status !== 'canceled' &&
    !shown.cancelAtPeriodEnd &&
    !shown.planRemoved;
  const lastPayment =
    shown.lastPaymentLabel?.trim() && shown.lastPaymentLabel.trim() !== 'Paid'
      ? shown.lastPaymentLabel.trim()
      : '';

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className={`absolute inset-0 cursor-pointer bg-black/60 transition-opacity duration-300 motion-reduce:transition-none ${
              visible ? 'opacity-100' : 'opacity-0'
            }`}
            aria-label="Close subscriber"
            onClick={onClose}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-busy={detailsLoading}
            aria-labelledby={titleId}
            className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-white/[0.08] bg-[#141414]/95 shadow-[0_24px_80px_rgba(0,0,0,0.45)] backdrop-blur-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:inset-y-3 sm:right-3 sm:rounded-[22px] sm:border ${
              visible ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <button
                type="button"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
                aria-label="Close"
                onClick={onClose}
              >
                <XMarkIcon className="h-5 w-5" aria-hidden />
              </button>

              <div className="mt-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="truncate text-base font-semibold tracking-tight text-white"
                  >
                    {shown.customerName}
                  </h2>
                  {email ? (
                    <p className="mt-1 truncate text-sm text-zinc-400">
                      {email}
                    </p>
                  ) : null}
                  {phone ? (
                    <p className="mt-0.5 text-sm text-zinc-400">{phone}</p>
                  ) : null}
                  {detailsLoading && !address ? (
                    <div className="mt-2 h-3.5 w-44 animate-pulse rounded bg-white/[0.06]" />
                  ) : address ? (
                    <p className="mt-0.5 text-sm text-zinc-400">{address}</p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusClassName}`}
                  >
                    {statusLabel}
                  </span>
                  {canCancel ? (
                    <span className="relative">
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-zinc-400 transition-colors hover:text-white"
                        aria-label="Subscriber actions"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setMenuOpen(current => !current)}
                      >
                        <EllipsisHorizontalIcon
                          className="h-5 w-5"
                          aria-hidden
                        />
                      </button>
                      {menuOpen ? (
                        <div
                          role="menu"
                          aria-label="Subscriber actions"
                          className="absolute right-0 z-10 mt-2 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#1c1c1c] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full cursor-pointer items-center px-3 py-2.5 text-left text-sm text-red-300 transition-colors hover:bg-white/10"
                            onClick={() => {
                              setMenuOpen(false);
                              setCancelOpen(true);
                            }}
                          >
                            Cancel subscription
                          </button>
                        </div>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              </div>

              {shown.cancelAtPeriodEnd ? (
                <p className="mt-6 text-sm text-amber-100/90">
                  Canceled — access until{' '}
                  {formatSubscriberBillingDate(shown.nextBillingAt)}. They will
                  not be billed again after that.
                </p>
              ) : null}
              {shown.status === 'past_due' ? (
                <p className="mt-6 text-sm text-amber-100/90">
                  The latest payment failed. They can update their card from the
                  link in their subscription email.
                </p>
              ) : null}

              {detailsLoading ? (
                <section className="mt-8" aria-hidden>
                  <div className="h-4 w-24 animate-pulse rounded bg-white/[0.06]" />
                  <div className="mt-3 h-4 w-40 animate-pulse rounded bg-white/[0.04]" />
                  <div className="mt-3 h-9 w-36 animate-pulse rounded-lg bg-white/[0.06]" />
                </section>
              ) : shown.visitStatus !== 'none' ? (
                <section
                  className="mt-8"
                  aria-labelledby="subscriber-visit-heading"
                >
                  <h3
                    id="subscriber-visit-heading"
                    className="text-sm font-semibold text-white"
                  >
                    {shown.visitStatus === 'completed'
                      ? 'This period'
                      : 'Next visit'}
                  </h3>
                  {shown.visitStatus === 'needs_visit' ? (
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-zinc-400">
                        Needs a visit this period. Book it, or send them a link
                        to pick a date.
                      </p>
                      <div className="flex flex-col gap-2">
                        <Button
                          type="button"
                          variant="inverse"
                          size="sm"
                          href={getOwnerCreateAppointmentPath({
                            membershipId: shown.id,
                            name: shown.customerName,
                            email: shown.email,
                            phone: shown.phone,
                            notes: shown.notes,
                            planName,
                            visitDurationMinutes:
                              shown.visitDurationMinutes ??
                              MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT,
                          })}
                        >
                          Book visit
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={sendingLink}
                          loading={sendingLink}
                          onClick={() => void sendScheduleLink()}
                        >
                          Send schedule link
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-white">
                        {shown.visitStatus === 'completed'
                          ? 'Visit complete'
                          : shown.periodVisitDate
                            ? formatSubscriberBillingDate(shown.periodVisitDate)
                            : 'Visit scheduled'}
                        {shown.periodVisitTime
                          ? ` · ${formatSubscriberVisitTime(shown.periodVisitTime)}`
                          : ''}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        href={ROUTES.DASHBOARD.BOOKINGS}
                      >
                        View appointment
                      </Button>
                    </div>
                  )}
                </section>
              ) : null}

              <section
                className="mt-8"
                aria-labelledby="subscriber-summary-heading"
              >
                <h3
                  id="subscriber-summary-heading"
                  className="text-sm font-semibold text-white"
                >
                  Summary
                </h3>
                <dl className="mt-2">
                  <SummaryRow
                    label="Plan"
                    value={
                      <Link
                        href={ROUTES.DASHBOARD.SUBSCRIPTIONS_DETAIL(planId)}
                        className="cursor-pointer font-medium text-white underline-offset-2 hover:underline"
                      >
                        {planName}
                      </Link>
                    }
                  />
                  <SummaryRow label="Schedule" value={shown.cadenceLabel} />
                  {detailsLoading ? (
                    <SummaryRow
                      label="Vehicle"
                      value={
                        <span className="inline-block h-3.5 w-28 animate-pulse rounded bg-white/[0.06]" />
                      }
                    />
                  ) : vehicle ? (
                    <SummaryRow label="Vehicle" value={vehicle} />
                  ) : null}
                  <SummaryRow
                    label="Started"
                    value={formatSubscriberBillingDate(shown.startedAt)}
                  />
                  <SummaryRow
                    label="Next invoice"
                    value={formatSubscriberBillingDateValue({
                      status: shown.status,
                      cancelAtPeriodEnd: shown.cancelAtPeriodEnd,
                      nextBillingAt: shown.nextBillingAt,
                    })}
                  />
                  {lastPayment ? (
                    <SummaryRow label="Last payment" value={lastPayment} />
                  ) : null}
                  {detailsLoading &&
                  typeof shown.totalSpendCents !== 'number' ? (
                    <SummaryRow
                      label="Total spend"
                      value={
                        <span className="inline-block h-3.5 w-14 animate-pulse rounded bg-white/[0.06]" />
                      }
                    />
                  ) : typeof shown.totalSpendCents === 'number' ? (
                    <SummaryRow
                      label="Total spend"
                      value={formatMembershipAmountCents(shown.totalSpendCents)}
                    />
                  ) : null}
                </dl>
              </section>

              <section className="mt-8" aria-label="Notes">
                <TextArea
                  label="Notes"
                  value={notes}
                  onChange={setNotes}
                  rows={4}
                  maxLength={2000}
                  hideCharCount
                  placeholder="Preferences, gate codes, best times…"
                  footerStart={
                    notesSaving ||
                    notes.trim() !== (shown.notes?.trim() || '') ? (
                      <div className="flex w-full justify-end">
                        <button
                          type="button"
                          className="cursor-pointer px-1 py-1 text-sm text-white underline underline-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500 disabled:no-underline"
                          disabled={notesSaving}
                          onClick={() => void saveNotes()}
                        >
                          {notesSaving ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    ) : null
                  }
                />
              </section>
            </div>
          </div>
        </div>,
        document.body
      )}
      <Modal
        isOpen={cancelOpen}
        onClose={() => {
          if (!canceling) setCancelOpen(false);
        }}
        title="Cancel subscription?"
        maxWidth="md"
        preventClose={canceling}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-zinc-400">
            {shown.customerName} will stop being billed for {planName}. Prefer
            canceling at period end so they keep access until{' '}
            {formatSubscriberBillingDate(shown.nextBillingAt)}.
          </p>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="inverse"
              fullWidth
              disabled={canceling}
              onClick={() => void cancelSubscription('cancel_at_period_end')}
            >
              Cancel at period end
            </Button>
            <Button
              type="button"
              variant="danger"
              fullWidth
              disabled={canceling}
              onClick={() => void cancelSubscription('cancel_now')}
            >
              Cancel now
            </Button>
            <Button
              type="button"
              variant="ghost"
              fullWidth
              disabled={canceling}
              onClick={() => setCancelOpen(false)}
            >
              Keep subscription
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};
