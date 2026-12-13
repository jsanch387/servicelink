'use client';

import { Button, toast } from '@/components/shared';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { ServiceDescriptionFormatted } from '@/features/business-profile/components/ServiceDescriptionFormatted';
import { useServiceDescriptionClamp } from '@/features/business-profile/hooks/useServiceDescriptionClamp';
import { SERVICE_CARD_DESCRIPTION_CLAMP_CLASS } from '@/features/business-profile/utils/serviceDescriptionDisplay';
import {
  ChevronRightIcon,
  EllipsisHorizontalIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  OwnerSubscriber,
  OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';
import {
  formatPlanPriceSummary,
  listPlanDetailPrices,
} from '../utils/planDetailPrices';
import { planDescriptionForDisplay } from '../utils/planDescription';
import { isOwnerSubscriberInActiveList } from '../utils/ownerSubscriberDisplay';
import { DeleteMembershipPlanModal } from './DeleteMembershipPlanModal';
import { OwnerSubscriptionCrumbs } from './OwnerSubscriptionCrumbs';
import { EditPlanDetailsDrawer } from './EditPlanDetailsDrawer';
import { SubscriptionsProPausedBanner } from './gates/SubscriptionsProPausedBanner';
import { OwnerSubscriptionPlanPrices } from './OwnerSubscriptionPlanPrices';

interface OwnerSubscriptionPlanDetailPageProps {
  plan: OwnerSubscriptionPlan;
  /** When false (Pro paused), hide Edit/Delete and description “Add one”. */
  catalogWritable?: boolean;
  /** Prefetched for this plan — avoids a client waterfall. */
  subscribers?: OwnerSubscriber[];
}

const menuItemClassName =
  'flex w-full cursor-pointer items-center px-3 py-2.5 text-left text-sm text-red-300 transition-colors hover:bg-white/10';

function PlanActionsMenu({ onDelete }: { onDelete: () => void }) {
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
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-zinc-300 transition-colors hover:border-white/30 hover:bg-white/5 hover:text-white"
        aria-label="Plan actions"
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
              aria-label="Plan actions"
              style={menuStyle}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#1c1c1c] py-1 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
            >
              <button
                type="button"
                role="menuitem"
                className={menuItemClassName}
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                Delete plan
              </button>
            </div>,
            document.body
          )
        : null}
    </span>
  );
}

export const OwnerSubscriptionPlanDetailPage: React.FC<
  OwnerSubscriptionPlanDetailPageProps
> = ({ plan, catalogWritable = true, subscribers: initialSubscribers }) => {
  const description = planDescriptionForDisplay(plan.description);
  const hasDescription = description.trim().length > 0;
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const { ref: descriptionClampRef, isTruncatable } =
    useServiceDescriptionClamp(description, isDescriptionExpanded);
  const showDescriptionToggle = isTruncatable || isDescriptionExpanded;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const activeSubscriberCount =
    initialSubscribers !== undefined
      ? initialSubscribers.filter(row => isOwnerSubscriberInActiveList(row))
          .length
      : plan.activeSubscriberCount;

  const priceSummary = useMemo(
    () => formatPlanPriceSummary(listPlanDetailPrices(plan)),
    [plan]
  );
  const canDelete = activeSubscriberCount === 0;

  const handleDelete = async () => {
    if (!canDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_PLAN(plan.id), {
        method: 'DELETE',
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !json?.success) {
        setDeleteError(json?.error ?? 'Could not delete plan. Try again.');
        setIsDeleting(false);
        return;
      }

      toast.success('Plan deleted.');
      window.location.assign(ROUTES.DASHBOARD.SUBSCRIPTIONS);
    } catch {
      setDeleteError('Could not delete plan. Try again.');
      setIsDeleting(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex-1 overflow-x-hidden overflow-y-auto bg-[var(--dashboard-bg)] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        <OwnerSubscriptionCrumbs
          items={[
            {
              label: 'Subscriptions',
              href: ROUTES.DASHBOARD.SUBSCRIPTIONS,
            },
            { label: plan.name },
          ]}
        />

        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {plan.name}
              </h1>
              {plan.isPublished ? (
                <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                  Active
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-sm text-zinc-500">{priceSummary}</p>
          </div>

          {catalogWritable ? (
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="inverse"
                size="sm"
                icon={<PencilSquareIcon className="h-4 w-4" aria-hidden />}
                onClick={() => setEditOpen(true)}
              >
                Edit plan
              </Button>
              <PlanActionsMenu
                onDelete={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              />
            </div>
          ) : null}
        </header>

        {!catalogWritable ? (
          <div className="mt-6">
            <SubscriptionsProPausedBanner
              activeMemberCount={activeSubscriberCount}
            />
          </div>
        ) : null}

        {catalogWritable ? (
          <EditPlanDetailsDrawer
            plan={plan}
            isOpen={editOpen}
            onClose={() => setEditOpen(false)}
          />
        ) : null}

        {catalogWritable ? (
          <DeleteMembershipPlanModal
            isOpen={deleteOpen}
            planName={plan.name}
            canDelete={canDelete}
            activeSubscriberCount={activeSubscriberCount}
            isDeleting={isDeleting}
            error={deleteError}
            onClose={() => {
              if (!isDeleting) setDeleteOpen(false);
            }}
            onConfirm={() => void handleDelete()}
          />
        ) : null}

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
          <OwnerSubscriptionPlanPrices
            plan={plan}
            subscribers={initialSubscribers}
            catalogWritable={catalogWritable}
          />

          <div className="space-y-8">
            <section aria-labelledby="plan-subscriber-summary-heading">
              <h2
                id="plan-subscriber-summary-heading"
                className="mb-3 text-sm font-semibold text-white"
              >
                Subscribers
              </h2>
              <Link
                href={ROUTES.DASHBOARD.SUBSCRIPTIONS_PLAN_SUBSCRIBERS(plan.id)}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 text-sm text-white transition-colors hover:bg-white/[0.05]"
              >
                <span>Active</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums text-zinc-200">
                  {activeSubscriberCount}
                  <ChevronRightIcon
                    className="h-4 w-4 text-zinc-500"
                    aria-hidden
                  />
                </span>
              </Link>
            </section>

            <section aria-labelledby="plan-description-heading">
              <h2
                id="plan-description-heading"
                className="mb-3 text-sm font-semibold text-white"
              >
                Description
              </h2>
              <div className="rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-4">
                {hasDescription ? (
                  <>
                    <div
                      ref={descriptionClampRef}
                      className={`text-sm leading-relaxed text-zinc-300 ${
                        isDescriptionExpanded
                          ? ''
                          : SERVICE_CARD_DESCRIPTION_CLAMP_CLASS
                      }`.trim()}
                    >
                      <ServiceDescriptionFormatted description={description} />
                    </div>
                    {showDescriptionToggle ? (
                      <button
                        type="button"
                        onClick={() => setIsDescriptionExpanded(prev => !prev)}
                        className="mt-2 inline-flex cursor-pointer touch-manipulation text-sm font-medium text-white transition-colors hover:text-zinc-200"
                        aria-expanded={isDescriptionExpanded}
                      >
                        {isDescriptionExpanded ? 'See less' : 'See more'}
                      </button>
                    ) : null}
                  </>
                ) : catalogWritable ? (
                  <p className="text-sm text-zinc-500">
                    No description yet.{' '}
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="cursor-pointer font-medium text-zinc-300 underline-offset-2 hover:text-white hover:underline"
                    >
                      Add one
                    </button>
                  </p>
                ) : (
                  <p className="text-sm text-zinc-500">No description yet.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
};
