/**
 * GET /api/availability/bookings
 *
 * Returns a page of V2 bookings (newest first) or the bookings in a date
 * range for the calendar. Used by the dashboard Bookings page.
 * Auth: Bearer (mobile) or cookies (web). Each row includes `payment`.
 */

import { listBookingsForOwner } from '@/features/availability/booking/server/listBookingsForOwner';
import { parseListBookingsQuery } from '@/features/availability/booking/server/parseListBookingsQuery';
import {
  appointmentRequestExpiryDate,
  expirePastAppointmentRequests,
} from '@/features/availability/services/expirePastAppointmentRequests';
import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import { assignedUserFilter } from '@/features/team/utils/bookingVisibility';
import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const parsed = parseListBookingsQuery(request.nextUrl.searchParams);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400 }
      );
    }

    const auth = await getAuthenticatedUser(request);
    if ('error' in auth) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { supabase } = auth;
    const authResult = await requireBusinessPermission(
      supabase,
      'bookings.read'
    );
    if (!authResult.ok) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }

    const asOf =
      parsed.query.kind === 'page'
        ? parsed.query.asOf
        : appointmentRequestExpiryDate();
    try {
      await expirePastAppointmentRequests(createSupabaseAdminClient(), {
        asOf,
        businessId: authResult.businessId,
      });
    } catch (expireError) {
      console.error(
        '[API] GET /api/availability/bookings expire requests:',
        expireError
      );
    }

    const scopedUserId = assignedUserFilter(
      authResult.context,
      parsed.query.assignedToMe
    );
    const query = scopedUserId
      ? { ...parsed.query, assignedToMe: true }
      : parsed.query;
    const page = await listBookingsForOwner(
      supabase,
      authResult.businessId,
      query,
      scopedUserId ? { assignedUserId: scopedUserId } : undefined
    );

    let totalCount: number | null = null;
    // bookings is not in the hand-written Database type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let countRequest = (supabase as any)
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', authResult.businessId);
    if (scopedUserId) {
      countRequest = countRequest.eq('assigned_user_id', scopedUserId);
    }
    const { count, error: countError } = await countRequest;
    if (!countError && typeof count === 'number') {
      totalCount = count;
    }

    return NextResponse.json({
      success: true,
      data: page.bookings,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
      totalCount,
    });
  } catch (err) {
    console.error('[API] GET /api/availability/bookings:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load bookings' },
      { status: 500 }
    );
  }
}
