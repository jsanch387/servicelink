import { getPublicAppointmentHubPath } from '@/constants/routes';
import { loadCustomerSmsOptIn } from '@/features/customer-management/server/loadCustomerSmsOptIn';
import { sendAvailabilityBookingCustomerConfirmationEmail } from '@/features/email/availability-booking-notification/sendAvailabilityBookingCustomerConfirmationEmail';
import { buildStripeCheckoutPaymentSummary } from '@/features/email/availability-booking-notification/buildAvailabilityBookingPaymentSummary';
import {
  buildBookingDepositReceivedSms,
  sendAndRecordSms,
} from '@/features/sms';
import { getEmailLinkBaseUrl } from '@/libs/stripe/appBaseUrl';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function notifyAppointmentHubDepositPaid(
  admin: SupabaseClient,
  input: {
    bookingId: string;
    businessId: string;
    depositCents: number;
    remainingCents: number;
    totalCents: number;
    hubCode: string;
  }
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const [{ data: booking }, { data: business }] = await Promise.all([
    db
      .from('bookings')
      .select(
        'id, customer_id, customer_name, customer_email, customer_phone, service_name, scheduled_date, start_time, duration_minutes, service_price_cents'
      )
      .eq('id', input.bookingId)
      .maybeSingle(),
    db
      .from('business_profiles')
      .select('business_name')
      .eq('id', input.businessId)
      .maybeSingle(),
  ]);

  if (!booking) return;

  const businessName =
    business?.business_name?.trim() || 'your service provider';
  const hubUrl = input.hubCode
    ? `${getEmailLinkBaseUrl()}${getPublicAppointmentHubPath(input.hubCode)}`
    : null;
  const customerEmail =
    typeof booking.customer_email === 'string'
      ? booking.customer_email.trim()
      : '';
  const customerPhone =
    typeof booking.customer_phone === 'string'
      ? booking.customer_phone.trim()
      : '';
  const customerId =
    typeof booking.customer_id === 'string' ? booking.customer_id : null;

  if (customerEmail.includes('@')) {
    try {
      await sendAvailabilityBookingCustomerConfirmationEmail(
        customerEmail,
        businessName,
        {
          customerName: booking.customer_name?.trim() || 'there',
          customerEmail,
          customerPhone: customerPhone || undefined,
          serviceName: booking.service_name?.trim() || 'Appointment',
          scheduledDate: booking.scheduled_date,
          startTime: booking.start_time,
          durationMinutes: Math.max(0, Number(booking.duration_minutes) || 0),
          servicePriceCents:
            typeof booking.service_price_cents === 'number'
              ? booking.service_price_cents
              : undefined,
          totalPriceCents: input.totalCents,
          createdByOwner: true,
          hubUrl,
          paymentSummary: buildStripeCheckoutPaymentSummary({
            paymentStatus:
              input.remainingCents > 0 ? 'deposit_paid' : 'paid_full',
            amountPaidCents: input.depositCents,
            remainingCents: input.remainingCents,
            totalPriceCents: input.totalCents,
            currency: 'usd',
            hasPriceLineItems: true,
          }),
        }
      );
    } catch (error) {
      console.error('[appointment-hub:checkout] confirmation email failed', {
        bookingId: input.bookingId,
        error,
      });
    }
  }

  if (!customerPhone) return;

  const optedIn = await loadCustomerSmsOptIn(admin, customerId);
  if (!optedIn) return;

  try {
    await sendAndRecordSms({
      admin,
      businessId: input.businessId,
      bookingId: input.bookingId,
      customerId,
      type: 'booking_deposit_received',
      to: customerPhone,
      message: buildBookingDepositReceivedSms({
        businessName,
        scheduledDate: booking.scheduled_date,
        startTime: booking.start_time,
        depositCents: input.depositCents,
        hubUrl,
      }),
      dedupeKey: `${input.bookingId}:booking_deposit_received`,
    });
  } catch (error) {
    console.error('[appointment-hub:checkout] confirmation SMS failed', {
      bookingId: input.bookingId,
      error,
    });
  }
}
