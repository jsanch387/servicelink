import { actorCanAccessBooking } from '@/features/team/utils/bookingVisibility';
import type { DashboardAccessContext } from '@/features/team/types/dashboardAccess';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingRow } from '../dashboard/utils/mapBookingRowToDisplay';
import { hydrateBookingRowsForDisplay } from './hydrateBookingRowsForDisplay';

export type LoadOwnerBookingDisplayResult =
  | {
      ok: true;
      booking: Awaited<ReturnType<typeof hydrateBookingRowsForDisplay>>[number];
    }
  | { ok: false; httpStatus: number; error: string };

/**
 * One booking in the same display shape as the list API, including payment.
 * Members only see a job assigned to them.
 */
export async function loadOwnerBookingDisplay(
  supabase: SupabaseClient<Database>,
  args: {
    businessId: string;
    bookingId: string;
    actor: DashboardAccessContext;
  }
): Promise<LoadOwnerBookingDisplayResult> {
  const bookingId = args.bookingId.trim();
  const businessId = args.businessId.trim();
  if (!bookingId || !businessId) {
    return { ok: false, httpStatus: 400, error: 'Booking ID required' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('bookings')
    .select('*')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (error) {
    return { ok: false, httpStatus: 500, error: 'Could not load booking' };
  }

  const row = data as BookingRow | null;
  if (!row?.id) {
    return { ok: false, httpStatus: 404, error: 'Booking not found' };
  }

  if (!actorCanAccessBooking(args.actor, row.assigned_user_id)) {
    return { ok: false, httpStatus: 404, error: 'Booking not found' };
  }

  const [booking] = await hydrateBookingRowsForDisplay(supabase, businessId, [
    row,
  ]);
  if (!booking) {
    return { ok: false, httpStatus: 404, error: 'Booking not found' };
  }

  return { ok: true, booking };
}
