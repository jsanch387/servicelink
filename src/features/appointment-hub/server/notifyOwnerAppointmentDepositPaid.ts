/**
 * In-app notice and Expo push when a customer pays an appointment deposit.
 * Best-effort: a duplicate or a failed insert does not undo the payment.
 * A duplicate notice does not send a second push.
 */

import { notificationMinimalDisplayTitle } from '@/features/notifications/utils/notificationMinimalDisplayTitle';
import { sendExpoPushToUser } from '@/features/push/server/sendExpoPushToUser';
import type { SupabaseClient } from '@supabase/supabase-js';

function formatUsdCents(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export async function notifyOwnerAppointmentDepositPaid(
  admin: SupabaseClient,
  input: { businessId: string; bookingId: string; depositCents: number }
): Promise<void> {
  const businessId = input.businessId.trim();
  const bookingId = input.bookingId.trim();
  if (!businessId || !bookingId) return;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;

  try {
    const [{ data: booking }, { data: profile, error: profileError }] =
      await Promise.all([
        db
          .from('bookings')
          .select('customer_name')
          .eq('id', bookingId)
          .eq('business_id', businessId)
          .maybeSingle(),
        db
          .from('business_profiles')
          .select('profile_id')
          .eq('id', businessId)
          .maybeSingle(),
      ]);

    const profileId =
      typeof profile?.profile_id === 'string' ? profile.profile_id.trim() : '';
    if (profileError || !profileId) {
      console.error('appointment deposit paid notification: no owner', {
        bookingId,
        profileError,
      });
      return;
    }

    const customerName =
      typeof booking?.customer_name === 'string'
        ? booking.customer_name.trim()
        : '';
    const amount = formatUsdCents(Math.max(0, input.depositCents));
    const title = notificationMinimalDisplayTitle(
      'appointment_deposit_paid',
      'booking',
      'Deposit paid',
      'Deposit paid'
    );
    const body = customerName ? `${customerName} · ${amount}` : amount;
    const { error } = await db.from('notifications').insert({
      user_id: profileId,
      type: 'appointment_deposit_paid',
      reference_type: 'booking',
      reference_id: bookingId,
      title,
      body,
      dedupe_key: `appointment_deposit_paid:${bookingId}`,
    });

    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (error) {
      if (code !== '23505') {
        console.error('appointment deposit paid notification:', error);
      }
      return;
    }

    await sendExpoPushToUser(admin, {
      userId: profileId,
      title,
      body,
      data: { reference_type: 'booking', reference_id: bookingId },
    });
  } catch (error) {
    console.error('appointment deposit paid notification:', error);
  }
}
