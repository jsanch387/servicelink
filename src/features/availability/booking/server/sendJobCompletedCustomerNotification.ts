/**
 * Customer notification after job_completed persistence.
 * Sends receipt SMS and/or email based on available contact info
 * (both when both exist). Failures do not roll back the DB commit.
 */

import {
  mapJobCompletedEmailFailureReason,
  sendJobCompletedInvoiceEmail,
} from '@/features/email/job-completed/sendJobCompletedInvoiceEmail';
import type { JobCompletedInvoiceEmailJob } from '@/features/email/job-completed/jobCompletedInvoiceTemplate';
import { buildJobCompletedInvoiceSms, sendAndRecordSms } from '@/features/sms';
import { loadCustomerSmsOptIn } from '@/features/customer-management/server/loadCustomerSmsOptIn';
import type { NotifyChannelOutcome } from '@/features/reviews/server/createReviewInviteIfEligible';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveAppointmentHubUrl } from '@/features/appointment-hub/server/resolveAppointmentHubUrl';
import { buildCustomerInvoiceUrl } from './buildInvoiceSnapshot';
import {
  buildJobCompletedTrace,
  logJobCompletedStage,
  maskEmailForLog,
  maskPhoneForLog,
} from './jobCompletedRouteLog';

export interface JobCompletedNotificationInput {
  admin: SupabaseClient<Database>;
  businessId: string;
  bookingId: string;
  visitId: string;
  customerId: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  customerName: string;
  businessName: string;
  invoicePublicToken: string;
  /** Prefer for SMS/email customer links when present. */
  invoiceShortCode?: string | null;
  includeReviewHint: boolean;
  serviceName?: string;
  scheduledDate?: string;
  startTime?: string;
  totalCents?: number;
  subtotalCents?: number;
  /** Tap to Pay tip. Omitted when the visit had none. */
  tipCents?: number;
  discount?: {
    label: string;
    discountCents: number;
  } | null;
  salesTax?: {
    label: string;
    taxCents: number;
  } | null;
  reviewUrl?: string | null;
  coveredByMembership?: boolean;
  jobs?: JobCompletedInvoiceEmailJob[];
  requestId?: string;
}

export interface JobCompletedNotificationResult {
  sms: NotifyChannelOutcome;
  email: NotifyChannelOutcome;
}

export async function sendJobCompletedCustomerNotification(
  input: JobCompletedNotificationInput
): Promise<JobCompletedNotificationResult> {
  const invoiceUrl = buildCustomerInvoiceUrl({
    publicToken: input.invoicePublicToken,
    shortCode: input.invoiceShortCode,
  });
  const hubUrl = await resolveAppointmentHubUrl(input.admin, {
    visitId: input.visitId.trim() || input.bookingId,
    businessId: input.businessId,
  });
  const appointmentUrl = hubUrl || invoiceUrl;
  const businessName = input.businessName.trim() || 'Your provider';
  const trace = buildJobCompletedTrace({
    requestId: input.requestId ?? input.bookingId,
    bookingId: input.bookingId,
    businessId: input.businessId,
  });

  const phone = input.customerPhone?.trim() || '';
  const recipient = input.customerEmail?.trim() || '';

  const sendSms = async (): Promise<NotifyChannelOutcome> => {
    if (!phone) {
      logJobCompletedStage(trace, 'notify_sms', {
        invoiceUrl,
        hubUrl,
        skipped: true,
        reason: 'no_phone',
      });
      return { sent: false, messageId: null, reason: 'no_phone' };
    }

    const optedIn = await loadCustomerSmsOptIn(input.admin, input.customerId);
    if (!optedIn) {
      logJobCompletedStage(trace, 'notify_sms', {
        invoiceUrl,
        hubUrl,
        skipped: true,
        reason: 'sms_opt_out',
      });
      return { sent: false, messageId: null, reason: 'sms_opt_out' };
    }

    logJobCompletedStage(trace, 'notify_sms', {
      invoiceUrl,
      hubUrl,
      appointmentUrl,
      invoicePublicToken: input.invoicePublicToken,
      toPhone: maskPhoneForLog(phone),
      includeReviewHint: input.includeReviewHint,
    });

    const smsResult = await sendAndRecordSms({
      admin: input.admin,
      businessId: input.businessId,
      bookingId: input.bookingId,
      customerId: input.customerId,
      type: 'job_completed',
      to: phone,
      message: buildJobCompletedInvoiceSms({
        businessName,
        appointmentUrl,
        includeReviewHint: input.includeReviewHint,
      }),
      dedupeKey: `${input.bookingId}:job_completed`,
      correlationId: input.bookingId,
    });

    if (smsResult.sent) {
      logJobCompletedStage(trace, 'notify_sms', {
        invoiceUrl,
        hubUrl,
        sent: true,
        messageId: smsResult.messageId,
      });
      return { sent: true, messageId: smsResult.messageId, reason: null };
    }

    logJobCompletedStage(trace, 'notify_sms', {
      invoiceUrl,
      hubUrl,
      sent: false,
      reason: smsResult.reason,
    });
    return { sent: false, messageId: null, reason: smsResult.reason };
  };

  const sendEmail = async (): Promise<NotifyChannelOutcome> => {
    if (!recipient) {
      return { sent: false, messageId: null, reason: 'no_email' };
    }

    logJobCompletedStage(trace, 'notify_email', {
      invoiceUrl,
      hubUrl,
      appointmentUrl,
      toEmail: maskEmailForLog(recipient),
      includeReviewHint: input.includeReviewHint,
    });

    const emailResult = await sendJobCompletedInvoiceEmail(recipient, {
      businessName,
      customerName: input.customerName,
      invoiceUrl,
      hubUrl,
      includeReviewHint: input.includeReviewHint,
      serviceName: input.serviceName,
      scheduledDate: input.scheduledDate,
      startTime: input.startTime,
      totalCents: input.totalCents,
      subtotalCents: input.subtotalCents,
      tipCents: input.tipCents,
      discount: input.discount,
      salesTax: input.salesTax,
      reviewUrl: input.reviewUrl,
      coveredByMembership: input.coveredByMembership === true,
      jobs: input.jobs,
    });

    if (emailResult.sent) {
      return {
        sent: true,
        messageId: emailResult.messageId,
        reason: null,
      };
    }

    return {
      sent: false,
      messageId: null,
      reason: mapJobCompletedEmailFailureReason(emailResult.error),
    };
  };

  const [sms, email] = await Promise.all([sendSms(), sendEmail()]);
  return { sms, email };
}
