/**
 * Customer-facing SMS templates (ServiceLink toll-free sender).
 * Lead with the business name so the customer knows who the text is from.
 * Keep messages short; opt-out always sits on its own line for clarity.
 */

import { formatBookingWallTime } from '@/features/availability/booking/utils/formatBookingWallTime';

const OPT_OUT = 'Reply STOP to opt out.';

/** Body, blank line, then opt-out (carrier compliance). */
function withOptOut(body: string): string {
  return `${body.trim()}\n\n${OPT_OUT}`;
}

function smsBusinessName(name: string | null | undefined): string {
  return name?.trim() || 'Your service provider';
}

export interface BookingSmsContext {
  businessName: string;
  /** YYYY-MM-DD */
  scheduledDate: string;
  /** HH:mm 24h wall time */
  startTime: string;
  /** Public appointment hub URL, when the visit already has a short link. */
  hubUrl?: string | null;
}

function withAppointmentHubLink(body: string, hubUrl?: string | null): string {
  const url = hubUrl?.trim();
  if (!url) return body;
  return `${body}\nView your appointment: ${url}`;
}

/** Formats a `YYYY-MM-DD` date as e.g. "Mon, Jun 15" without timezone drift. */
function formatBookingDate(scheduledDate: string): string {
  const [y, m, d] = scheduledDate.split('-').map(Number);
  if (!y || !m || !d) return scheduledDate;
  // Date-only, constructed in local time (month is 0-based) so no tz shift.
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateAndTime(ctx: BookingSmsContext): {
  date: string;
  time: string;
} {
  return {
    date: formatBookingDate(ctx.scheduledDate),
    time: formatBookingWallTime(ctx.startTime, 'en'),
  };
}

export function buildBookingConfirmedSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    withAppointmentHubLink(
      `Your appointment with ${name} is confirmed for ${date} at ${time}.`,
      ctx.hubUrl
    )
  );
}

function formatSmsMoney(cents: number): string {
  const dollars = Math.max(0, cents) / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

/** Owner created the visit and a deposit is required to hold the time. */
export function buildBookingDepositRequiredSms(
  ctx: BookingSmsContext & { depositCents: number }
): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  const amount = formatSmsMoney(ctx.depositCents);
  const hubUrl = ctx.hubUrl?.trim();
  const payLine = hubUrl
    ? `A ${amount} deposit is requested to confirm: ${hubUrl}`
    : `A ${amount} deposit is requested to confirm.`;
  return withOptOut(
    `Your appointment with ${name} is pending for ${date} at ${time}. ${payLine}`
  );
}

/** Sent after the customer pays the hub deposit. */
export function buildBookingDepositReceivedSms(
  ctx: BookingSmsContext & { depositCents: number }
): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  const amount = formatSmsMoney(ctx.depositCents);
  return withOptOut(
    withAppointmentHubLink(
      `Your ${amount} deposit with ${name} is received. Your appointment is confirmed for ${date} at ${time}.`,
      ctx.hubUrl
    )
  );
}

/** Sent when a customer submits a public appointment request. */
export function buildBookingRequestReceivedSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    withAppointmentHubLink(
      `We received your appointment request with ${name} for ${date} at ${time}. We'll text you when it's confirmed.`,
      ctx.hubUrl
    )
  );
}

/** Sent when a request's day passes without the business confirming it. */
export function buildBookingRequestExpiredSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    `Your appointment request with ${name} for ${date} at ${time} expired because it wasn't confirmed.`
  );
}

/** Sent when the business approves a public appointment request. */
export function buildBookingRequestApprovedSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    withAppointmentHubLink(
      `Your appointment with ${name} was confirmed for ${date} at ${time}.`,
      ctx.hubUrl
    )
  );
}

/** Sent when the business denies a public appointment request. */
export function buildBookingRequestDeniedSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    `Your appointment request with ${name} for ${date} at ${time} was not confirmed. That time is no longer held.`
  );
}

export function buildBookingReminderSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    `Reminder: Your appointment with ${name} is coming up on ${date} at ${time}.`
  );
}

/** Sent when a confirmed appointment is canceled. */
export function buildBookingCanceledSms(
  ctx: BookingSmsContext & {
    depositCents?: number | null;
    depositResolution?: 'refunded' | 'kept' | null;
    refundPending?: boolean;
  }
): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  const lead = `Your appointment with ${name} for ${date} at ${time} was canceled.`;
  const depositCents = Math.max(0, Math.round(ctx.depositCents ?? 0));
  if (depositCents > 0 && ctx.depositResolution === 'refunded') {
    const amount = formatSmsMoney(depositCents);
    const deposit = ctx.refundPending
      ? `Your ${amount} deposit refund is on the way.`
      : `Your ${amount} deposit will be refunded.`;
    return withOptOut(`${lead} ${deposit}`);
  }
  if (depositCents > 0 && ctx.depositResolution === 'kept') {
    return withOptOut(
      `${lead} The ${formatSmsMoney(depositCents)} deposit was kept.`
    );
  }
  return withOptOut(lead);
}

/** Sent when the owner moves a confirmed appointment to a new date or time. */
export function buildBookingRescheduledSms(ctx: BookingSmsContext): string {
  const { date, time } = formatDateAndTime(ctx);
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    `Your appointment with ${name} was rescheduled to ${date} at ${time}.`
  );
}

/** Next membership period — customer should pick a visit via scheduleUrl. */
export function buildMembershipVisitReminderSms(ctx: {
  businessName: string;
  scheduleUrl: string;
}): string {
  const name = smsBusinessName(ctx.businessName);
  const url = ctx.scheduleUrl.trim();
  return withOptOut(
    url
      ? `${name}: Your subscription period started. Schedule your visit: ${url}`
      : `${name}: Your subscription period started. Schedule your visit.`
  );
}

/**
 * Owner “Send schedule link” (e.g. after a canceled visit) — ask to book,
 * without implying a new billing period started.
 */
export function buildMembershipScheduleLinkSms(ctx: {
  businessName: string;
  scheduleUrl: string;
}): string {
  const name = smsBusinessName(ctx.businessName);
  const url = ctx.scheduleUrl.trim();
  return withOptOut(
    url
      ? `${name}: Your subscription needs a date for the next visit: ${url}`
      : `${name}: Your subscription needs a date for the next visit.`
  );
}

/** Sent when the business marks themselves en route. */
export function buildOnMyWaySms(ctx: { businessName: string }): string {
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(`${name} is on the way for your appointment.`);
}

/** Sent when the business marks the job as started / in progress. */
export function buildJobStartedSms(ctx: { businessName: string }): string {
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(`${name} has started your service.`);
}

/**
 * Sent when the owner taps Done — physical work finished, before close-out.
 */
export function buildWorkFinishedSms(ctx: { businessName: string }): string {
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(`${name} has finished your service.`);
}

/** Sent when the business marks the job complete (no receipt link). */
export function buildJobCompletedSms(ctx: { businessName: string }): string {
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(`${name} has completed your appointment. Thank you!`);
}

/** Customer bill link. Same `/b/` URL as the invoice email. */
export function buildCustomerInvoiceSms(ctx: {
  businessName: string;
  invoiceUrl: string;
}): string {
  const name = smsBusinessName(ctx.businessName);
  const url = ctx.invoiceUrl.trim();
  return withOptOut(
    url
      ? `${name}: Your invoice is ready: ${url}`
      : `${name}: Your invoice is ready.`
  );
}

/** Completion SMS. Prefer the appointment hub so receipt and review live in one place. */
export function buildJobCompletedInvoiceSms(ctx: {
  businessName: string;
  appointmentUrl: string;
  includeReviewHint?: boolean;
}): string {
  const name = smsBusinessName(ctx.businessName);
  const url = ctx.appointmentUrl.trim();
  const completeLine = url
    ? `${name}: Your appointment is complete.\nView appointment: ${url}`
    : `${name}: Your appointment is complete.`;
  return withOptOut(
    ctx.includeReviewHint
      ? `${completeLine}\n\nWe'd greatly appreciate a review.`
      : completeLine
  );
}

/**
 * Standalone review invite SMS (non-receipt paths only).
 * Prefer {@link buildJobCompletedInvoiceSms} when a completion text is also
 * being sent — avoid double-texting.
 */
export function buildReviewRequestSms(ctx: {
  businessName: string;
  reviewUrl: string;
}): string {
  const name = smsBusinessName(ctx.businessName);
  return withOptOut(
    `Enjoyed your service from ${name}? Leave a quick review: ${ctx.reviewUrl}`
  );
}

/**
 * Unanswered sent-quote nudge. Always include the same `/q/` URL as the email.
 * `lead` is the shared sentence from quote reminder copy.
 */
export function buildQuoteReminderSms(ctx: {
  lead: string;
  publicQuoteUrl: string;
}): string {
  const url = ctx.publicQuoteUrl.trim();
  const lead = ctx.lead.trim();
  return withOptOut(url ? `${lead} ${url}` : lead);
}
