/**
 * GET /api/availability/bookings/[id]
 *
 * Requires bookings.read. Returns one booking in the list display shape,
 * including `payment` so cancel can see a collected online deposit.
 *
 * PATCH /api/availability/bookings/[id]
 *
 * Requires bookings.write. Status and reschedule writes use the service-role
 * client, scoped to the caller's shop. A real slot change emails and texts
 * the customer. Web and mobile share this handler.
 *
 * DELETE /api/availability/bookings/[id]
 *
 * Requires bookings.delete. The delete uses the service-role client, scoped
 * to the caller's shop.
 *
 * Auth: `getAuthenticatedUser` (mobile Bearer or web cookie) — same as `/actions`.
 */

import { mapBookingRowToDisplay } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import { attachPaymentSummaryToDisplay } from '@/features/availability/booking/dashboard/utils/attachPaymentSummaryToDisplay';
import { approveRequestedBooking } from '@/features/availability/services/approveRequestedBooking';
import { denyRequestedBooking } from '@/features/availability/services/denyRequestedBooking';
import {
  deleteBookingForOwner,
  rescheduleBookingForOwner,
  updateBookingStatus,
  type BookingStatusUpdate,
} from '@/features/availability/services/bookingService';
import { syncBookingPaymentTaxAfterDiscount } from '@/features/availability/booking/server/syncBookingPaymentTaxAfterDiscount';
import { completeBookingWithSideEffects } from '@/features/availability/services/completeBookingWithSideEffects';
import { cancelBookingWithDeposit } from '@/features/availability/booking/server/cancelBookingWithDeposit';
import { loadOwnerBookingDisplay } from '@/features/availability/booking/server/loadOwnerBookingDisplay';
import {
  BOOKING_PAYMENT_REFUND_DISPLAY_COLUMNS,
  selectWithOptionalRefundColumns,
} from '@/features/availability/booking/server/bookingPaymentRefundColumns';
import { getReviewInviteRequestId } from '@/features/reviews/server/reviewInviteRouteLog';
import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_STATUSES: BookingStatusUpdate[] = ['completed', 'cancelled'];

async function loadPaymentRowForBooking(
  supabase: SupabaseClient,
  bookingId: string
) {
  const { data } = await selectWithOptionalRefundColumns({
    columns:
      'payment_status, payment_method_selected, currency, total_amount_cents, paid_online_amount_cents, remaining_amount_cents, required_online_amount_cents, tax_cents, tax_rate_bps, tip_cents, session_payment_amount_cents, session_fees_total_cents, session_discounts_total_cents',
    refundColumns: BOOKING_PAYMENT_REFUND_DISPLAY_COLUMNS,
    select: columns =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any)
        .from('booking_payments')
        .select(columns)
        .eq('booking_id', bookingId)
        .maybeSingle(),
  });

  return data as {
    payment_status: string | null;
    payment_method_selected: string | null;
    currency: string | null;
    total_amount_cents: number | null;
    paid_online_amount_cents: number | null;
    remaining_amount_cents: number | null;
    required_online_amount_cents?: number | null;
    tax_cents?: number | null;
    tax_rate_bps?: number | null;
    tip_cents?: number | null;
    session_payment_amount_cents?: number | null;
    session_fees_total_cents?: number | null;
    session_discounts_total_cents?: number | null;
    deposit_resolution?: string | null;
    refunded_amount_cents?: number | null;
    refund_status?: string | null;
  } | null;
}

async function getWritableBusinessId(supabase: SupabaseClient<Database>) {
  const resolved = await requireBusinessPermission(supabase, 'bookings.write');
  if (!resolved.ok) {
    return { error: resolved.error, status: resolved.status };
  }
  return { businessId: resolved.businessId };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bookingId } = await params;
    if (!bookingId?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Booking ID required' },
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

    const resolved = await requireBusinessPermission(
      auth.supabase,
      'bookings.read'
    );
    if (!resolved.ok) {
      return NextResponse.json(
        { success: false, error: resolved.error },
        { status: resolved.status }
      );
    }

    const loaded = await loadOwnerBookingDisplay(auth.supabase, {
      businessId: resolved.businessId,
      bookingId: bookingId.trim(),
      actor: resolved.context,
    });
    if (!loaded.ok) {
      return NextResponse.json(
        { success: false, error: loaded.error },
        { status: loaded.httpStatus }
      );
    }

    return NextResponse.json({ success: true, data: loaded.booking });
  } catch (err) {
    console.error('[API] GET /api/availability/bookings/[id]:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load booking' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bookingId } = await params;
    if (!bookingId?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Booking ID required' },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    const status = body.status as string | undefined;
    const scheduledDate =
      typeof body.scheduledDate === 'string' ? body.scheduledDate : undefined;
    const startTime =
      typeof body.startTime === 'string' ? body.startTime : undefined;

    const hasStatus = Boolean(status?.trim());
    const hasReschedule =
      Boolean(scheduledDate?.trim()) && Boolean(startTime?.trim());

    if (hasStatus && hasReschedule) {
      return NextResponse.json(
        {
          success: false,
          error: 'Send either status or scheduledDate/startTime, not both.',
        },
        { status: 400 }
      );
    }

    if (!hasStatus && !hasReschedule) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Provide status ("completed" | "cancelled" | "confirmed") or scheduledDate + startTime to reschedule.',
        },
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
    const authResult = await getWritableBusinessId(supabase);
    if ('status' in authResult) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }

    const { businessId } = authResult;
    const admin = createSupabaseAdminClient();

    if (hasReschedule) {
      const d = scheduledDate!.trim();
      const t = startTime!.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        return NextResponse.json(
          { success: false, error: 'scheduledDate must be YYYY-MM-DD' },
          { status: 400 }
        );
      }
      if (!/^\d{1,2}:\d{2}$/.test(t)) {
        return NextResponse.json(
          { success: false, error: 'startTime must be HH:mm (24-hour)' },
          { status: 400 }
        );
      }

      const result = await rescheduleBookingForOwner(admin, {
        businessId,
        bookingId: bookingId.trim(),
        scheduledDate: d,
        startTimeHHmm: t,
      });

      if (!result.ok) {
        return NextResponse.json(
          { success: false, error: result.error },
          { status: result.httpStatus }
        );
      }

      await syncBookingPaymentTaxAfterDiscount(result.row, admin);
      const payment = await loadPaymentRowForBooking(admin, bookingId.trim());
      const display = attachPaymentSummaryToDisplay(
        mapBookingRowToDisplay(result.row),
        result.row,
        payment
      );

      return NextResponse.json({
        success: true,
        data: display,
      });
    }

    if (status === 'confirmed') {
      const approved = await approveRequestedBooking(admin, {
        businessId,
        bookingId: bookingId.trim(),
      });
      if (!approved.ok) {
        return NextResponse.json(
          { success: false, error: approved.error },
          { status: approved.httpStatus }
        );
      }
      const payment = await loadPaymentRowForBooking(admin, bookingId.trim());
      return NextResponse.json({
        success: true,
        data: attachPaymentSummaryToDisplay(
          mapBookingRowToDisplay(approved.row),
          approved.row,
          payment
        ),
      });
    }

    if (!status || !ALLOWED_STATUSES.includes(status as BookingStatusUpdate)) {
      return NextResponse.json(
        { success: false, error: 'Status must be "completed" or "cancelled"' },
        { status: 400 }
      );
    }

    if (status === 'cancelled') {
      const denied = await denyRequestedBooking(admin, {
        businessId,
        bookingId: bookingId.trim(),
      });
      if (denied.handled) {
        if (!denied.ok) {
          return NextResponse.json(
            { success: false, error: denied.error },
            { status: denied.httpStatus }
          );
        }
        return NextResponse.json({
          success: true,
          data: mapBookingRowToDisplay(denied.row),
        });
      }
    }

    if (status === 'cancelled') {
      const rawResolution = body.depositResolution;
      const depositResolution =
        rawResolution === 'refund' || rawResolution === 'keep'
          ? rawResolution
          : null;
      if (
        rawResolution != null &&
        rawResolution !== 'refund' &&
        rawResolution !== 'keep'
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'depositResolution must be "refund" or "keep".',
          },
          { status: 400 }
        );
      }

      const cancelled = await cancelBookingWithDeposit(admin, {
        businessId,
        bookingId: bookingId.trim(),
        depositResolution,
      });
      if (!cancelled.ok) {
        return NextResponse.json(
          { success: false, error: cancelled.error },
          { status: cancelled.httpStatus }
        );
      }

      const payment = await loadPaymentRowForBooking(admin, bookingId.trim());
      return NextResponse.json({
        success: true,
        data: attachPaymentSummaryToDisplay(
          mapBookingRowToDisplay(cancelled.row),
          cancelled.row,
          payment
        ),
      });
    }

    // Completion runs the shared lifecycle path (status + maintenance + the
    // single SMS-first/email-fallback completion notification) so web and the
    // mobile `job_completed` action behave identically.
    const updated =
      status === 'completed'
        ? ((
            await completeBookingWithSideEffects(
              admin,
              admin,
              bookingId,
              {
                requestId: getReviewInviteRequestId(request),
                source: 'web_patch',
              },
              businessId
            )
          )?.booking ?? null)
        : await updateBookingStatus(
            admin,
            bookingId,
            status as BookingStatusUpdate,
            businessId
          );

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Booking not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: mapBookingRowToDisplay(updated),
    });
  } catch (err) {
    console.error('[API] PATCH /api/availability/bookings/[id]:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update booking' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: bookingId } = await params;
    if (!bookingId?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Booking ID required' },
        { status: 400 }
      );
    }

    const auth = await getAuthenticatedUser(_request);
    if ('error' in auth) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const resolved = await requireBusinessPermission(
      auth.supabase,
      'bookings.delete'
    );
    if (!resolved.ok) {
      return NextResponse.json(
        { success: false, error: resolved.error },
        { status: resolved.status }
      );
    }
    const result = await deleteBookingForOwner(createSupabaseAdminClient(), {
      businessId: resolved.businessId,
      bookingId: bookingId.trim(),
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.httpStatus }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[API] DELETE /api/availability/bookings/[id]:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to delete booking' },
      { status: 500 }
    );
  }
}
