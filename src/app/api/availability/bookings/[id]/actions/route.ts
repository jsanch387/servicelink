/**
 * POST /api/availability/bookings/[id]/actions
 *
 * Owner-only, data-driven booking actions. The body names an `action`
 * (e.g. `on_the_way`, `job_started`, `job_completed`); each action is defined in
 * the {@link BOOKING_ACTIONS} registry, which bundles the `job_status`
 * transition, the states it's valid from, and the customer SMS to send. Adding a
 * new action = a new registry entry (no new route).
 *
 * Semantics — state first, SMS second:
 *   1. The `job_status` transition is the authoritative outcome and is applied
 *      race-safely (`WHERE job_status IN (allowedFrom)`), which gives
 *      idempotency: a repeated/concurrent call that finds the booking already in
 *      the target (or an invalid) state returns `409` and sends no SMS.
 *   2. The customer SMS is a best-effort notification sent *after* the
 *      transition and logged to `sms_messages`. A failed/skipped send does NOT
 *      roll back the state — the job genuinely started/completed. The response
 *      reports the SMS outcome under `sms` so the app can surface a soft warning.
 *
 * Auth: `getAuthenticatedUser` (mobile Bearer token or web cookie). Bookings are
 * read/updated through the RLS-scoped session client; an explicit `business_id`
 * check adds defense-in-depth. Rate limited via `assertOwnerSmsSendRateLimits`
 * (SMS costs money).
 */

import {
  ALL_BOOKING_ACTION_TYPES,
  getBookingAction,
} from '@/features/availability/booking/server/bookingActionCatalog';
import { handleJobCompletedAction } from '@/features/availability/booking/server/handleJobCompletedAction';
import {
  handleWorkFinishedAction,
  WORK_FINISHED_ACTION,
} from '@/features/availability/booking/server/handleWorkFinishedAction';
import { JOB_COMPLETED_ACTION } from '@/features/availability/booking/server/jobCompletedTypes';
import {
  jobStatusLabel,
  type JobStatus,
} from '@/features/availability/booking/jobStatus';
import { sendAndRecordSms } from '@/features/sms';
import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import { actorCanAccessBooking } from '@/features/team/utils/bookingVisibility';
import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { assertOwnerSmsSendRateLimits } from '@/server/rateLimit/ownerSmsSendRateLimit';
import { NextRequest, NextResponse } from 'next/server';

interface BookingForAction {
  id: string;
  business_id: string;
  status: string | null;
  job_status: string | null;
  customer_phone: string | null;
  customer_id: string | null;
  assigned_user_id?: string | null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const bookingId = id?.trim();
    if (!bookingId) {
      return NextResponse.json(
        { success: false, error: 'Booking ID required' },
        { status: 400 }
      );
    }

    // 1. Parse the request body.
    const body = (await request.json().catch(() => ({}))) as {
      action?: unknown;
      notify?: unknown;
    };
    const requested = typeof body.action === 'string' ? body.action.trim() : '';

    // 2. Authenticate (Bearer for mobile, cookies for web).
    const auth = await getAuthenticatedUser(request);
    if ('error' in auth) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const resolved = await requireBusinessPermission(
      auth.supabase,
      'bookings.run'
    );
    if (!resolved.ok) {
      return NextResponse.json(
        { success: false, error: resolved.error },
        { status: resolved.status }
      );
    }

    const { data: businessData, error: businessError } =
      await // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (auth.supabase as any)
        .from('business_profiles')
        .select('id, business_name')
        .eq('id', resolved.businessId)
        .single();

    const business = businessData as {
      id: string;
      business_name: string | null;
    } | null;

    if (businessError || !business) {
      return NextResponse.json(
        { success: false, error: 'Business profile not found' },
        { status: 404 }
      );
    }

    // 3b. Complete sheet — fees, payment, invoice (Phase 1).
    if (requested === JOB_COMPLETED_ACTION) {
      return handleJobCompletedAction({
        request,
        bookingId,
        rawBody: body,
        auth,
        business,
        access: resolved.context,
      });
    }

    // 3c. Handoff action (Done / Skip) — separate from job_status registry.
    if (requested === WORK_FINISHED_ACTION) {
      if (typeof body.notify !== 'boolean') {
        return NextResponse.json(
          {
            success: false,
            error: 'notify (boolean) is required for work_finished.',
          },
          { status: 400 }
        );
      }
      return handleWorkFinishedAction({
        request,
        bookingId,
        notify: body.notify,
        auth,
        business,
        access: resolved.context,
      });
    }

    const config = getBookingAction(requested);
    if (!config) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unknown or missing action.',
          validActions: ALL_BOOKING_ACTION_TYPES,
        },
        { status: 400 }
      );
    }

    // 4. Load booking. RLS restricts SELECT to the owner's bookings; the
    // business_id check below is belt-and-suspenders.

    const { data: bookingData, error: bookingError } =
      await // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (auth.supabase as any)
        .from('bookings')
        .select(
          'id, business_id, status, job_status, customer_phone, customer_id, assigned_user_id'
        )
        .eq('id', bookingId)
        .maybeSingle();

    if (bookingError) {
      return NextResponse.json(
        { success: false, error: 'Could not load booking' },
        { status: 500 }
      );
    }

    const booking = bookingData as BookingForAction | null;

    if (
      !booking ||
      booking.business_id !== business.id ||
      !actorCanAccessBooking(resolved.context, booking.assigned_user_id)
    ) {
      return NextResponse.json(
        { success: false, error: 'Booking not found' },
        { status: 404 }
      );
    }

    // 5. Booking must be active (confirmed) to run job actions.
    if ((booking.status ?? '').trim() !== 'confirmed') {
      return NextResponse.json(
        {
          success: false,
          error: 'Only confirmed appointments can be updated.',
        },
        { status: 409 }
      );
    }

    // 6. Validate the job_status transition.
    const current = (booking.job_status ?? 'not_started') as JobStatus;
    if (current === config.jobStatus) {
      return NextResponse.json(
        {
          success: false,
          error: `This appointment is already marked ${config.label}.`,
          jobStatus: current,
        },
        { status: 409 }
      );
    }
    if (!config.allowedFromJobStatus.includes(current)) {
      return NextResponse.json(
        {
          success: false,
          error: `Can't mark "${config.label}" — the job is currently ${jobStatusLabel(
            current
          )}.`,
          jobStatus: current,
        },
        { status: 409 }
      );
    }

    // 7. Rate limit before mutating (caps both SMS cost and action spam).
    const rate = await assertOwnerSmsSendRateLimits(request, auth.user.id);
    if (!rate.ok) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please slow down.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSec) },
        }
      );
    }

    // 8. Apply the transition race-safely. The `IN (allowedFrom)` guard means a
    // concurrent request that already moved the booking yields 0 rows here →
    // we treat it as "already changed" and send no SMS. Admin write so teammates
    // (SELECT-only RLS) can run the job after `bookings.run`.
    const admin = createSupabaseAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: updated, error: updateError } = await (admin as any)
      .from('bookings')
      .update({ job_status: config.jobStatus })
      .eq('id', booking.id)
      .eq('status', 'confirmed')
      .in('job_status', config.allowedFromJobStatus)
      .select('job_status')
      .maybeSingle();

    if (updateError) {
      return NextResponse.json(
        { success: false, error: 'Could not update booking.' },
        { status: 500 }
      );
    }

    if (!updated) {
      // Lost the race / already transitioned by another request.
      return NextResponse.json(
        {
          success: false,
          error: `This appointment was already updated.`,
        },
        { status: 409 }
      );
    }

    // Actual visit start clock — job_started only; never overwrite an existing stamp.
    if (requested === 'job_started') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: startedAtError } = await (admin as any)
        .from('bookings')
        .update({ job_started_at: new Date().toISOString() })
        .eq('id', booking.id)
        .is('job_started_at', null);
      if (startedAtError) {
        console.error(
          '[booking-actions] job_started_at stamp failed',
          startedAtError
        );
      }
    }

    const newJobStatus = (updated as { job_status: string }).job_status;

    // 9. Non-completing actions: best-effort customer notification (state
    // already changed above).
    const businessName =
      business.business_name?.trim() || 'Your service provider';
    const sendResult = await sendAndRecordSms({
      admin,
      businessId: business.id,
      bookingId: booking.id,
      customerId: booking.customer_id,
      type: config.smsType,
      to: booking.customer_phone,
      message: config.buildMessage({ businessName }),
      dedupeKey: config.oncePerBooking
        ? `${booking.id}:${config.smsType}`
        : null,
      correlationId: booking.id,
    });

    const sms = sendResult.sent
      ? { sent: true as const, messageId: sendResult.messageId }
      : { sent: false as const, reason: sendResult.reason };

    return NextResponse.json({
      success: true,
      action: config.type,
      jobStatus: newJobStatus,
      sms,
    });
  } catch (err) {
    console.error('[API] POST /api/availability/bookings/[id]/actions:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to run booking action' },
      { status: 500 }
    );
  }
}
