import { formatDurationMinutes } from '@/features/availability/booking/utils/formatDuration';
import { formatBookingWallTime } from '@/features/availability/booking/utils/formatBookingWallTime';

export function formatAppointmentHubPaymentMethod(
  method: string | null | undefined
): string | null {
  const value = method?.trim().toLowerCase() ?? '';
  if (!value || value === 'none') return null;
  if (value === 'pay_now' || value === 'tap_to_pay') return 'Card';
  if (value === 'pay_in_person') return 'Paid at visit';
  if (value === 'membership') return 'Membership';
  if (value === 'cash') return 'Cash';
  if (value === 'payment_app') return 'Payment app';
  if (value === 'other') return 'Other';
  return method?.trim() || null;
}

export function formatAppointmentHubMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function formatAppointmentHubWhen(
  scheduledDate: string,
  startTime: string
): string {
  const date = new Date(`${scheduledDate}T12:00:00`);
  const dateLabel = Number.isNaN(date.getTime())
    ? scheduledDate
    : date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
  const timeLabel = formatBookingWallTime(startTime.trim().slice(0, 5), 'en');
  return `${dateLabel} at ${timeLabel}`;
}

export function formatAppointmentHubDuration(minutes: number): string {
  return formatDurationMinutes(minutes, 'en');
}

export function formatAppointmentHubDayTime(
  scheduledDate: string,
  startTime: string
): string {
  const date = new Date(`${scheduledDate}T12:00:00`);
  const dateLabel = Number.isNaN(date.getTime())
    ? scheduledDate
    : date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
  const timeLabel = formatBookingWallTime(startTime.trim().slice(0, 5), 'en');
  return `${dateLabel} · ${timeLabel}`;
}

export function appointmentHubDaysUntil(
  scheduledDate: string,
  now = new Date()
): number {
  const target = new Date(`${scheduledDate}T12:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const visit = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  );
  return Math.round((visit.getTime() - today.getTime()) / 86_400_000);
}

export function formatAppointmentHubConfirmedHeadline(
  scheduledDate: string,
  now = new Date()
): string {
  const days = appointmentHubDaysUntil(scheduledDate, now);
  if (days <= 0) return 'See you today';
  if (days === 1) return 'See you tomorrow';
  if (days <= 14) return `See you in ${days} days`;
  const date = new Date(`${scheduledDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return 'You’re booked';
  return `See you ${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

export function formatAppointmentHubAddress(parts: {
  street?: string | null;
  unit?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): { title: string; detail: string } {
  const line1 = [parts.street?.trim(), parts.unit?.trim()]
    .filter(Boolean)
    .join(', ');
  const cityState = [parts.city?.trim(), parts.state?.trim()]
    .filter(Boolean)
    .join(', ');
  const line2 = [cityState, parts.zip?.trim()].filter(Boolean).join(' ');
  if (!line1 && !line2) {
    return { title: 'Location', detail: '' };
  }
  return {
    title: line1 || line2,
    detail: line1 ? line2 : '',
  };
}

export function formatAppointmentHubPublicLocation(input: {
  locationType: string | null;
  shop: {
    street?: string | null;
    unit?: string | null;
    city?: string | null;
    state?: string | null;
    zip?: string | null;
  };
  customerCity?: string | null;
  customerState?: string | null;
}): { kind: 'shop' | 'mobile'; title: string; detail: string } {
  if (input.locationType === 'shop') {
    const shop = formatAppointmentHubAddress(input.shop);
    if (shop.title !== 'Location') {
      return { kind: 'shop', title: shop.title, detail: shop.detail };
    }
    return { kind: 'shop', title: 'At the shop', detail: '' };
  }

  const cityState = [input.customerCity?.trim(), input.customerState?.trim()]
    .filter(Boolean)
    .join(', ');
  return {
    kind: 'mobile',
    title: 'At your address',
    detail: cityState,
  };
}
