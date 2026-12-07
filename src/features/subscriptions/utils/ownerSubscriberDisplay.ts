import type { OwnerSubscriberStatus } from '../types/ownerSubscriptionPlan';

/** Same statuses as plan-card / delete-block active counts. */
const ACTIVE_OWNER_SUBSCRIBER_STATUSES = new Set<OwnerSubscriberStatus>([
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'paused',
]);

export function isOwnerSubscriberCountedAsActive(
  status: OwnerSubscriberStatus
): boolean {
  return ACTIVE_OWNER_SUBSCRIBER_STATUSES.has(status);
}

/** Live members on a current plan — not canceled history or a removed plan. */
export function isCurrentOwnerSubscriber(subscriber: {
  status: OwnerSubscriberStatus;
  planRemoved?: boolean;
}): boolean {
  return (
    isOwnerSubscriberCountedAsActive(subscriber.status) &&
    !subscriber.planRemoved
  );
}

/**
 * Scheduled cancel (still has access until period / cancel_at).
 * Listed under Canceled — access-until lives on banner / tooltip.
 */
export function isSubscriberCancelScheduled(
  status: OwnerSubscriberStatus,
  cancelAtPeriodEnd?: boolean
): boolean {
  return Boolean(cancelAtPeriodEnd) && status !== 'canceled';
}

/**
 * Active list filter: still subscribed with no cancel requested.
 * Cancel-at-period-end counts under Canceled (they’ve already canceled).
 */
export function isOwnerSubscriberInActiveList(subscriber: {
  status: OwnerSubscriberStatus;
  planRemoved?: boolean;
  cancelAtPeriodEnd?: boolean;
}): boolean {
  return (
    isCurrentOwnerSubscriber(subscriber) &&
    !isSubscriberCancelScheduled(
      subscriber.status,
      subscriber.cancelAtPeriodEnd
    )
  );
}

/** Canceled list filter: cancel requested, fully canceled, incomplete, or removed plan. */
export function isOwnerSubscriberInCanceledList(subscriber: {
  status: OwnerSubscriberStatus;
  planRemoved?: boolean;
  cancelAtPeriodEnd?: boolean;
}): boolean {
  return !isOwnerSubscriberInActiveList(subscriber);
}

export function formatSubscriberPlanLabel(
  planName: string,
  planRemoved?: boolean
): string {
  const name = planName.trim();
  if (planRemoved) {
    if (!name || name === 'Plan') return 'Removed plan';
    return `${name} (removed)`;
  }
  return name || 'Plan';
}

export type OwnerSubscriberListFilter = 'active' | 'canceled';

/** Rows loaded at once on the owner subscriber lists. */
export const OWNER_SUBSCRIBER_PAGE_SIZE = 20;

/** Second filter pill: “Canceled” when every row is canceled/canceling, else “Ended”. */
export function formatOwnerSubscriberEndedFilterLabel(
  allCanceled: boolean
): string {
  return allCanceled ? 'Canceled' : 'Ended';
}

export function isOwnerSubscriberCanceledForFilterLabel(subscriber: {
  status: OwnerSubscriberStatus;
  cancelAtPeriodEnd?: boolean;
}): boolean {
  return (
    subscriber.status === 'canceled' ||
    isSubscriberCancelScheduled(subscriber.status, subscriber.cancelAtPeriodEnd)
  );
}

export const OWNER_SUBSCRIBER_STATUS_STYLES: Record<
  OwnerSubscriberStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className: 'border-emerald-400/20 bg-emerald-500/10 text-emerald-300',
  },
  trialing: {
    label: 'Trial',
    className: 'border-sky-400/20 bg-sky-500/10 text-sky-300',
  },
  past_due: {
    label: 'Past due',
    className: 'border-amber-400/20 bg-amber-500/10 text-amber-300',
  },
  unpaid: {
    label: 'Unpaid',
    className: 'border-amber-400/20 bg-amber-500/10 text-amber-300',
  },
  paused: {
    label: 'Paused',
    className: 'border-white/10 bg-white/[0.04] text-zinc-400',
  },
  canceled: {
    label: 'Canceled',
    className: 'border-white/10 bg-white/[0.04] text-zinc-500',
  },
  incomplete: {
    label: 'Incomplete',
    className: 'border-white/10 bg-white/[0.04] text-zinc-500',
  },
};

/** GlassCard blur tint by membership health (matches quotes/bookings). */
export function getSubscriberStatusBlurClass(
  status: OwnerSubscriberStatus,
  cancelAtPeriodEnd?: boolean
): string {
  if (cancelAtPeriodEnd && status !== 'canceled') return 'bg-amber-500';
  switch (status) {
    case 'active':
    case 'trialing':
      return 'bg-emerald-500';
    case 'past_due':
    case 'unpaid':
      return 'bg-amber-500';
    case 'canceled':
    case 'incomplete':
    case 'paused':
    default:
      return 'bg-zinc-500';
  }
}

export function getSubscriberStatusDotClass(
  status: OwnerSubscriberStatus,
  cancelAtPeriodEnd?: boolean
): string {
  if (cancelAtPeriodEnd && status !== 'canceled') return 'bg-amber-400';
  switch (status) {
    case 'active':
      return 'bg-emerald-400';
    case 'trialing':
      return 'bg-sky-400';
    case 'past_due':
    case 'unpaid':
      return 'bg-amber-400';
    default:
      return 'bg-zinc-500';
  }
}

export function getSubscriberStatusLabel(
  status: OwnerSubscriberStatus,
  cancelAtPeriodEnd?: boolean
): string {
  if (isSubscriberCancelScheduled(status, cancelAtPeriodEnd)) return 'Canceled';
  return OWNER_SUBSCRIBER_STATUS_STYLES[status].label;
}

/** Pill styles — scheduled cancel uses amber, not green Active. */
export function getSubscriberStatusClassName(
  status: OwnerSubscriberStatus,
  cancelAtPeriodEnd?: boolean
): string {
  if (isSubscriberCancelScheduled(status, cancelAtPeriodEnd)) {
    return 'border-amber-400/25 bg-amber-500/10 text-amber-200';
  }
  return OWNER_SUBSCRIBER_STATUS_STYLES[status].className;
}

export function formatSubscriberBillingDate(date: string | null): string {
  if (!date) return '—';
  try {
    const d = date.includes('T')
      ? new Date(date)
      : new Date(`${date}T12:00:00`);
    if (Number.isNaN(d.getTime())) return date;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return date;
  }
}

/** `HH:mm` / `HH:mm:ss` → `9 AM` or `9:30 AM`. */
export function formatSubscriberVisitTime(
  time: string | null | undefined
): string {
  const raw = time?.trim() ?? '';
  if (!raw) return '';
  const [hStr, mStr] = raw.split(':');
  const h = Number.parseInt(hStr ?? '', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  if (!Number.isFinite(h) || h < 0 || h > 23) return raw.slice(0, 5);
  const minute = Number.isFinite(m) ? m : 0;
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  const ampm = h < 12 ? 'AM' : 'PM';
  return minute === 0
    ? `${h12} ${ampm}`
    : `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export function subscriberHasUpcomingBill(args: {
  status: OwnerSubscriberStatus;
  cancelAtPeriodEnd?: boolean;
  planRemoved?: boolean;
}): boolean {
  if (args.planRemoved || args.status === 'canceled') return false;
  return !isSubscriberCancelScheduled(args.status, args.cancelAtPeriodEnd);
}

/** Next bill column — date when they will be charged, otherwise —. */
export function formatSubscriberBillingDateValue(args: {
  status: OwnerSubscriberStatus;
  cancelAtPeriodEnd?: boolean;
  nextBillingAt: string | null;
  planRemoved?: boolean;
}): string {
  if (!subscriberHasUpcomingBill(args)) return '—';
  return formatSubscriberBillingDate(args.nextBillingAt);
}
