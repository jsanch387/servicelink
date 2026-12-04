/**
 * PATCH /api/reviews/[id]
 *
 * Set or clear owner reply on a ServiceLink review.
 * Auth: Bearer (mobile) or cookie (web). Requires reviews.write.
 * Body: { ownerReplyBody: string | null }
 * Google reviews are not updatable here (only `reviews` table).
 */

import type { ReviewUpdateResponse } from '@/features/reviews/dashboard/api/types';
import { updateDashboardReview } from '@/features/reviews/dashboard/server/updateDashboardReview';
import { validateUpdateReviewBody } from '@/features/reviews/dashboard/server/validateUpdateReviewBody';
import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { NextResponse } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const reviewId = id?.trim();
    if (!reviewId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Review id is required',
        } satisfies ReviewUpdateResponse,
        { status: 400 }
      );
    }

    const auth = await getAuthenticatedUser(request);
    if ('error' in auth) {
      return NextResponse.json(
        {
          success: false,
          error: auth.error,
        } satisfies ReviewUpdateResponse,
        { status: auth.status }
      );
    }

    const resolved = await requireBusinessPermission(
      auth.supabase,
      'reviews.write'
    );

    if (!resolved.ok) {
      return NextResponse.json(
        {
          success: false,
          error: resolved.error,
        } satisfies ReviewUpdateResponse,
        { status: resolved.status }
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid JSON body',
        } satisfies ReviewUpdateResponse,
        { status: 400 }
      );
    }

    const parsed = validateUpdateReviewBody(rawBody);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error } satisfies ReviewUpdateResponse,
        { status: 400 }
      );
    }

    const updated = await updateDashboardReview(
      auth.supabase,
      resolved.businessId,
      reviewId,
      parsed.value
    );

    if (!updated.ok) {
      return NextResponse.json(
        { success: false, error: updated.error } satisfies ReviewUpdateResponse,
        { status: updated.status }
      );
    }

    return NextResponse.json({
      success: true,
      review: updated.review,
    } satisfies ReviewUpdateResponse);
  } catch (err) {
    console.error('[reviews] PATCH /api/reviews/[id] failed', err);
    return NextResponse.json(
      {
        success: false,
        error: 'Unexpected server error',
      } satisfies ReviewUpdateResponse,
      { status: 500 }
    );
  }
}
