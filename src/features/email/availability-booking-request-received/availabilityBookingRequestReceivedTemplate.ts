import {
  serviceLinkEmailCta,
  serviceLinkEmailDetailRow,
  serviceLinkEmailSection,
  wrapServiceLinkEmail,
} from '../utils/serviceLinkEmailLayout';
import type { AvailabilityBookingRequestReceivedPayload } from './types';

function businessLabel(businessName: string): string {
  return businessName.trim() || 'your provider';
}

function greetingName(customerName: string | null | undefined): string | null {
  const name = customerName?.trim();
  return name || null;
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

export function getAvailabilityBookingRequestReceivedSubject(): string {
  return 'We received your appointment request';
}

function bodyCopy(payload: AvailabilityBookingRequestReceivedPayload): string {
  const hello = greetingName(payload.customerName);
  const lead = hello ? `Hi ${hello}, we` : 'We';
  return `${lead} received your appointment request. We'll take a look, and we'll let you know once it's confirmed.`;
}

export function buildAvailabilityBookingRequestReceivedPlainText(
  payload: AvailabilityBookingRequestReceivedPayload
): string {
  const business = businessLabel(payload.businessName);
  const service = payload.serviceName.trim() || 'Appointment';
  const when = `${formatDateLong(payload.scheduledDate)} at ${formatTimeHHmm(payload.startTime)}`;

  const hubUrl = payload.hubUrl?.trim() || '';
  return [
    'Request received',
    '',
    bodyCopy(payload),
    '',
    `Service: ${service}`,
    `When: ${when}`,
    ...(hubUrl ? ['', `View your appointment: ${hubUrl}`] : []),
    '',
    `Sent for ${business} via ServiceLink`,
  ].join('\n');
}

export function buildAvailabilityBookingRequestReceivedHtml(
  payload: AvailabilityBookingRequestReceivedPayload
): string {
  const business = businessLabel(payload.businessName);
  const service = payload.serviceName.trim() || 'Appointment';
  const when = `${formatDateLong(payload.scheduledDate)} at ${formatTimeHHmm(payload.startTime)}`;
  const year = new Date().getFullYear();

  return wrapServiceLinkEmail({
    title: 'Request received',
    heading: 'Request received',
    subtitle: bodyCopy(payload),
    bodyHtml: [
      serviceLinkEmailSection(
        'Details',
        [
          serviceLinkEmailDetailRow('Service', service),
          serviceLinkEmailDetailRow('When', when, { isLast: true }),
        ].join('')
      ),
      payload.hubUrl?.trim()
        ? serviceLinkEmailCta(payload.hubUrl.trim(), 'View appointment')
        : '',
    ]
      .filter(Boolean)
      .join(''),
    footerHtml: `Sent for ${business} via ServiceLink.<br>&copy; ${year} ServiceLink.`,
  });
}
