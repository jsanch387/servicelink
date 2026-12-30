import { submitAppointmentHubReview } from '@/features/appointment-hub/server/submitAppointmentHubReview';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { getClientIp } from '@/server/rateLimit/getClientIp';
import { assertPublicAppointmentHubRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      code?: unknown;
      rating?: unknown;
      body?: unknown;
    } | null;

    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const rating =
      typeof body?.rating === 'number'
        ? body.rating
        : typeof body?.rating === 'string'
          ? Number(body.rating)
          : NaN;
    const reviewBody = typeof body?.body === 'string' ? body.body : '';

    if (!code) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found' },
        { status: 404 }
      );
    }

    const rateLimited = await assertPublicAppointmentHubRateLimits(
      getClientIp(request),
      code
    );
    if (rateLimited) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many requests. Please try again in a few minutes.',
        },
        { status: 429 }
      );
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { success: false, error: 'Pick a star rating so we know how we did.' },
        { status: 400 }
      );
    }

    const result = await submitAppointmentHubReview(
      createSupabaseAdminClient(),
      { code, rating, body: reviewBody }
    );

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[API] POST /api/public/appointment-hub/review', err);
    return NextResponse.json(
      { success: false, error: 'Failed to submit review' },
      { status: 500 }
    );
  }
}
