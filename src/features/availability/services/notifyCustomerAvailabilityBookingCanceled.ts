/**
 * Best-effort customer email and SMS after an owner cancels a booking.
 * Both channels send when both contacts exist. Failures never roll back the
 * cancel. SMS is logged through sendAndRecordSms (owner message history).
 */

import { wallClockHHmm } from '@/features/availability/booking/utils/wallClockHHmm';
import { sendAvailabilityBookingCanceledEmail } from '@/features/email/availability-booking-canceled/sendAvailabilityBookingCanceledEmail';
import { buildBookingCanceledSms, sendAndRecordSms } from '@/features/sms';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingRow } from '../booking/dashboard/utils/mapBookingRowToDisplay';
import { selectWithOptionalRefundColumns } from '../booking/server/bookingPaymentRefundColumns';

export const CUSTOMER_BOOKING_CANCELED_SMS_TYPE = 'booking_canceled';

const SMS_SKIP_REASONS = new Set([
  'duplicate',
  'no_phone',
  'sms_opt_out',
  'carrier_opt_out',
  'not_eligible',
  'not_configured',
]);

function formatUsdCents(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.trim().toUpperCase() || 'USD',
  }).format(Math.max(0, cents) / 100);
}

export async function notifyCustomerAvailabilityBookingCanceled(
  supabase: SupabaseClient<Database>,
  booking: BookingRow
): Promise<void> {
  const bookingId = String(booking.id ?? '').trim();
  const businessId = String(booking.business_id ?? '').trim();
  const scheduledDate = String(booking.scheduled_date ?? '').trim();
  const startTime = wallClockHHmm(String(booking.start_time ?? ''));
  if (!bookingId || !businessId || !scheduledDate || !startTime) return;

  const { data: business } = await supabase
    .from('business_profiles')
    .select('business_name, business_slug')
    .eq('id', businessId)
    .maybeSingle();

  const biz = business as {
    business_name?: string | null;
    business_slug?: string | null;
  } | null;

  const businessName =
    biz?.business_name?.trim() || biz?.business_slug?.trim() || 'your provider';

  const { data: payment } = await selectWithOptionalRefundColumns<{
    currency: string | null;
    paid_online_amount_cents: number | null;
    deposit_resolution?: string | null;
    refunded_amount_cents?: number | null;
    refund_status?: string | null;
  } | null>({
    columns: 'currency, paid_online_amount_cents',
    refundColumns: 'deposit_resolution, refunded_amount_cents, refund_status',
    select: columns =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any)
        .from('booking_payments')
        .select(columns)
        .eq('booking_id', booking.id)
        .maybeSingle(),
  });

  const resolution =
    payment?.deposit_resolution === 'refunded' ||
    payment?.deposit_resolution === 'kept'
      ? payment.deposit_resolution
      : null;
  const amountCents =
    resolution === 'refunded'
      ? Math.max(
          0,
          Number(payment?.refunded_amount_cents) ||
            Number(payment?.paid_online_amount_cents) ||
            0
        )
      : Math.max(0, Number(payment?.paid_online_amount_cents) || 0);
  const refundPending = payment?.refund_status === 'pending';
  const depositAmountLabel =
    resolution && amountCents > 0
      ? formatUsdCents(amountCents, String(payment?.currency ?? 'usd'))
      : null;

  const sendEmail = async () => {
    const email = booking.customer_email?.trim() || '';
    if (!email) return;
    try {
      const result = await sendAvailabilityBookingCanceledEmail(email, {
        businessName,
        serviceName: booking.service_name?.trim() || 'Appointment',
        scheduledDate,
        startTime,
        depositResolution: resolution,
        depositAmountLabel,
        refundPending,
      });
      if (!result.sent) {
        console.warn('[booking-canceled] customer email failed', {
          bookingId,
          reason: result.error,
        });
      }
    } catch (e) {
      console.warn('[booking-canceled] customer email failed', {
        bookingId,
        message: e instanceof Error ? e.message.slice(0, 200) : String(e),
      });
    }
  };

  const sendSms = async () => {
    const phone = booking.customer_phone?.trim() || '';
    if (!phone) return;

    let admin: SupabaseClient<Database>;
    try {
      admin = createSupabaseAdminClient();
    } catch (e) {
      console.warn('[booking-canceled] sms skipped, admin client unavailable', {
        bookingId,
        message: e instanceof Error ? e.message.slice(0, 200) : String(e),
      });
      return;
    }

    const sms = await sendAndRecordSms({
      admin,
      businessId,
      bookingId,
      customerId: booking.customer_id,
      type: CUSTOMER_BOOKING_CANCELED_SMS_TYPE,
      to: phone,
      message: buildBookingCanceledSms({
        businessName,
        scheduledDate,
        startTime,
        depositCents: resolution ? amountCents : 0,
        depositResolution: resolution,
        refundPending,
      }),
      dedupeKey: `${bookingId}:${CUSTOMER_BOOKING_CANCELED_SMS_TYPE}`,
    });
    if (!sms.sent && !SMS_SKIP_REASONS.has(sms.reason)) {
      console.warn('[booking-canceled] customer sms failed', {
        bookingId,
        reason: sms.reason,
      });
    }
  };

  await Promise.all([sendEmail(), sendSms()]);
}
