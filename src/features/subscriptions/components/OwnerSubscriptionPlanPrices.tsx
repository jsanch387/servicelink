'use client';

import { Button, Modal, toast } from '@/components/shared';
import { API_ROUTES } from '@/constants/routes';
import { formatDurationMinutes } from '@/features/availability/booking/utils/formatDuration';
import {
  ArrowPathIcon,
  EllipsisHorizontalIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  OwnerSubscriber,
  OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';
import {
  formatCadenceOptionLabel,
  formatSubscriptionPriceCents,
} from '../utils/formatSubscriptionPrice';
import {
  listPlanDetailPrices,
  planUpdateWithoutPrice,
  type PlanDetailPriceRow,
} from '../utils/planDetailPrices';
import { isOwnerSubscriberInActiveList } from '../utils/ownerSubscriberDisplay';
import { AddPlanPriceModal } from './AddPlanPriceModal';

function formatOptionDuration(minutes: number): string {
  if (minutes >= 60 && minutes % 30 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hr' : `${hours} hrs`;
  }
  return formatDurationMinutes(minutes);
}

function subscriberLabel(count: number): string {
  if (count === 0) return 'None yet';
  if (count === 1) return '1 active';
  return `${count} active`;
}

function priceLabel(row: PlanDetailPriceRow): string {
  const amount = formatSubscriptionPriceCents(row.priceCents);
  const cadence = formatCadenceOptionLabel(row);
  return row.optionName
    ? `${amount} ${cadence} · ${row.optionName}`
    : `${amount} ${cadence}`;
}

function activeCountForPrice(
  row: PlanDetailPriceRow,
  rows: PlanDetailPriceRow[],
  subscribers: OwnerSubscriber[] | undefined
): number | null {
  if (!subscribers) return null;
  const active = subscribers.filter(subscriber =>
    isOwnerSubscriberInActiveList(subscriber)
  );
  if (rows.length === 1) return active.length;
  return active.filter(subscriber => subscriber.planPriceId === row.id).length;
}

const menuItemClassName =
  'flex w-full cursor-pointer items-center px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/10';

function PriceRowMenu({
  label,
  onEdit,
  onDelete,
}: {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const rootRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !rootRef.current) return;
    const place = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuStyle({
        position: 'fixed',
        top: rect.bottom + 8,
        right: Math.max(12, window.innerWidth - rect.right),
        width: 176,
        zIndex: 80,
      });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
        aria-label={`Actions for ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(current => !current)}
      >
        <EllipsisHorizontalIcon className="h-5 w-5" aria-hidden />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${label}`}
              style={menuStyle}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#1c1c1c] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
            >
              <button
                type="button"
                role="menuitem"
                className={`${menuItemClassName} text-white`}
                onClick={() => {
                  setOpen(false);
                  onEdit();
                }}
              >
                Edit price
              </button>
              <button
                type="button"
                role="menuitem"
                className={`${menuItemClassName} text-red-300`}
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                Delete price
              </button>
            </div>,
            document.body
          )
        : null}
    </span>
  );
}

export const OwnerSubscriptionPlanPrices: React.FC<{
  plan: OwnerSubscriptionPlan;
  subscribers?: OwnerSubscriber[];
  catalogWritable: boolean;
}> = ({ plan, subscribers, catalogWritable }) => {
  const router = useRouter();
  const rows = useMemo(() => listPlanDetailPrices(plan), [plan]);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<PlanDetailPriceRow | null>(null);
  const [pending, setPending] = useState<PlanDetailPriceRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const pendingCount =
    pending == null ? null : activeCountForPrice(pending, rows, subscribers);
  const isLastPrice = rows.length <= 1;
  const blockedBySubscribers = (pendingCount ?? 0) > 0;
  const canDelete = Boolean(pending) && !isLastPrice && !blockedBySubscribers;

  const closeDelete = () => {
    if (isDeleting) return;
    setPending(null);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!pending || !canDelete) return;
    const payload = planUpdateWithoutPrice(plan, pending.id);
    if (!payload) {
      setDeleteError('A plan needs at least one price.');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_PLAN(plan.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setDeleteError(
          json?.error ?? 'Could not delete this price. Try again.'
        );
        setIsDeleting(false);
        return;
      }
      toast.success('Price deleted.');
      setPending(null);
      setIsDeleting(false);
      router.refresh();
    } catch {
      setDeleteError('Could not delete this price. Try again.');
      setIsDeleting(false);
    }
  };

  return (
    <section aria-labelledby="plan-pricing-heading">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2
          id="plan-pricing-heading"
          className="text-sm font-semibold text-white"
        >
          Prices
        </h2>
        {catalogWritable ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setAddOpen(true)}
            icon={<PlusIcon className="h-3.5 w-3.5" aria-hidden />}
          >
            Add price
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">No prices on this plan yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Price
                </th>
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Option
                </th>
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Subscribers
                </th>
                {catalogWritable ? (
                  <th scope="col" className="pb-2 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const count = activeCountForPrice(row, rows, subscribers);
                const label = priceLabel(row);
                return (
                  <tr
                    key={row.id}
                    className="border-b border-white/[0.06] last:border-b-0"
                  >
                    <td className="py-3.5 pr-4 align-middle">
                      <p className="text-sm font-semibold tracking-tight text-white">
                        {formatSubscriptionPriceCents(row.priceCents)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
                        <ArrowPathIcon
                          className="h-3 w-3 shrink-0"
                          aria-hidden
                        />
                        {formatCadenceOptionLabel(row)}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 align-middle">
                      {row.optionName ? (
                        <p className="text-sm text-white">{row.optionName}</p>
                      ) : null}
                      <p
                        className={
                          row.optionName
                            ? 'mt-0.5 text-xs text-zinc-500'
                            : 'text-sm text-zinc-300'
                        }
                      >
                        {formatOptionDuration(row.visitDurationMinutes)}
                      </p>
                    </td>
                    <td
                      className={`py-3.5 pr-4 align-middle text-sm ${
                        count === 0 ? 'text-zinc-500' : 'text-zinc-200'
                      }`}
                    >
                      {count == null ? '—' : subscriberLabel(count)}
                    </td>
                    {catalogWritable ? (
                      <td className="py-3.5 text-right align-middle">
                        <PriceRowMenu
                          label={label}
                          onEdit={() => {
                            setAddOpen(false);
                            setEditing(row);
                          }}
                          onDelete={() => {
                            setDeleteError(null);
                            setPending(row);
                          }}
                        />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AddPlanPriceModal
        plan={plan}
        price={editing}
        hasSubscribers={
          editing != null &&
          (activeCountForPrice(editing, rows, subscribers) ?? 0) > 0
        }
        isOpen={addOpen || editing != null}
        onClose={() => {
          setAddOpen(false);
          setEditing(null);
        }}
      />

      <Modal
        isOpen={pending != null}
        onClose={closeDelete}
        title={canDelete ? 'Delete price' : "Can't delete price"}
        maxWidth="sm"
        preventClose={isDeleting}
        uniformHorizontalPadding16
      >
        <div className="space-y-4">
          {pending && canDelete ? (
            <>
              <p className="text-sm text-zinc-200">
                Delete{' '}
                <span className="font-semibold text-white">
                  {priceLabel(pending)}
                </span>
                ?
              </p>
              <p className="text-sm text-zinc-500">
                New customers won&apos;t see this price. This can&apos;t be
                undone from the dashboard.
              </p>
            </>
          ) : null}
          {pending && isLastPrice && !blockedBySubscribers ? (
            <p className="text-sm text-zinc-200">
              A plan needs at least one price. Add another price before deleting
              this one.
            </p>
          ) : null}
          {pending && !isLastPrice && blockedBySubscribers ? (
            <>
              <p className="text-sm text-zinc-200">
                <span className="font-semibold text-white">
                  {priceLabel(pending)}
                </span>{' '}
                still has{' '}
                {pendingCount === 1
                  ? '1 active subscriber'
                  : `${pendingCount} active subscribers`}
                .
              </p>
              <p className="text-sm text-zinc-500">
                Cancel those subscriptions first. We won&apos;t cancel their
                billing for you.
              </p>
            </>
          ) : null}

          {deleteError ? (
            <div className="rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
              {deleteError}
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            {canDelete ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeDelete}
                  disabled={isDeleting}
                  className="sm:order-1"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => void confirmDelete()}
                  disabled={isDeleting}
                  loading={isDeleting}
                  className="sm:order-2"
                >
                  Delete price
                </Button>
              </>
            ) : (
              <Button type="button" variant="secondary" onClick={closeDelete}>
                Got it
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </section>
  );
};
