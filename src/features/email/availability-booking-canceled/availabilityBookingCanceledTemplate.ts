import {
  serviceLinkEmailDetailRow,
  serviceLinkEmailSection,
  wrapServiceLinkEmail,
} from '../utils/serviceLinkEmailLayout';
import type { AvailabilityBookingCanceledPayload } from './types';

function businessLabel(businessName: string): string {
  return businessName.trim() || 'your provider';
}

function formatTimeHHmm(hhmm: string): string {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return hhmm.trim();
  const hour = parseInt(match[1], 10);
  const min = match[2];
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${h12}:${min} ${ampm}`;
}

function formatDateLong(dateStr: string): string {
  const date = new Date(`${dateStr.trim()}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr.trim();
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getAvailabilityBookingCanceledSubject(
  businessName: string
): string {
  return `Your appointment with ${businessLabel(businessName)} was canceled`;
}

function bodyCopy(payload: AvailabilityBookingCanceledPayload): string {
  return `Your appointment with ${businessLabel(payload.businessName)} was canceled.`;
}

function depositCopy(
  payload: AvailabilityBookingCanceledPayload
): string | null {
  const amount = payload.depositAmountLabel?.trim();
  if (!amount) return null;
  if (payload.depositResolution === 'refunded') {
    return payload.refundPending
      ? `Your ${amount} deposit refund is on the way.`
      : `Your ${amount} deposit will be refunded.`;
  }
  if (payload.depositResolution === 'kept') {
    return `The ${amount} deposit was kept.`;
  }
  return null;
}

export function buildAvailabilityBookingCanceledPlainText(
  payload: AvailabilityBookingCanceledPayload
): string {
  const business = businessLabel(payload.businessName);
  const service = payload.serviceName.trim() || 'Appointment';
  const when = `${formatDateLong(payload.scheduledDate)} at ${formatTimeHHmm(payload.startTime)}`;

  return [
    'Appointment canceled',
    '',
    bodyCopy(payload),
    ...(depositCopy(payload) ? ['', depositCopy(payload)!] : []),
    '',
    `Service: ${service}`,
    `When: ${when}`,
    '',
    `Sent for ${business} via ServiceLink`,
  ].join('\n');
}

export function buildAvailabilityBookingCanceledHtml(
  payload: AvailabilityBookingCanceledPayload
): string {
  const business = businessLabel(payload.businessName);
  const service = payload.serviceName.trim() || 'Appointment';
  const when = `${formatDateLong(payload.scheduledDate)} at ${formatTimeHHmm(payload.startTime)}`;
  const year = new Date().getFullYear();

  return wrapServiceLinkEmail({
    title: 'Appointment canceled',
    heading: 'Appointment canceled',
    subtitle: [bodyCopy(payload), depositCopy(payload)]
      .filter(Boolean)
      .join(' '),
    bodyHtml: serviceLinkEmailSection(
      'Details',
      [
        serviceLinkEmailDetailRow('Service', service),
        serviceLinkEmailDetailRow('When', when, { isLast: true }),
      ].join('')
    ),
    footerHtml: `Sent for ${business} via ServiceLink.<br>&copy; ${year} ServiceLink.`,
  });
}
