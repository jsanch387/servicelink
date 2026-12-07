/**
 * GET /api/memberships/subscribers
 * Owner: list customer memberships for the current business.
 *
 * Auth: `getAuthenticatedUser` (mobile Bearer or web cookie).
 */

import { listOwnerCustomerMembershipsPage } from '@/features/subscriptions/server/listOwnerCustomerMemberships';
import { OWNER_SUBSCRIBER_PAGE_SIZE } from '@/features/subscriptions/utils/ownerSubscriberDisplay';
import {
  getMembershipsRequestId,
  membershipsJsonResponse,
} from '@/features/subscriptions/server/membershipsTransactionLog';
import { requireOwnerMembershipsSubscriberAccess } from '@/features/subscriptions/server/requireOwnerMembershipsSubscriberAccess';

export async function GET(req: Request) {
  const requestId = getMembershipsRequestId(req);
  try {
    const ctx = await requireOwnerMembershipsSubscriberAccess(req);
    if (!ctx.ok) return ctx.response;

    const url = new URL(req.url);
    const planId = url.searchParams.get('planId');
    const list =
      url.searchParams.get('list') === 'canceled' ? 'canceled' : 'active';
    const limit = Number(url.searchParams.get('limit'));
    const offset = Number(url.searchParams.get('offset'));
    const result = await listOwnerCustomerMembershipsPage(
      ctx.supabase,
      ctx.businessId,
      {
        planId,
        list,
        limit: Number.isFinite(limit) ? limit : OWNER_SUBSCRIBER_PAGE_SIZE,
        offset: Number.isFinite(offset) ? offset : 0,
      }
    );

    if (!result.ok) {
      return membershipsJsonResponse(
        ctx.requestId,
        { success: false, error: result.error },
        { status: 500 }
      );
    }

    return membershipsJsonResponse(ctx.requestId, {
      success: true,
      subscribers: result.subscribers,
      total: result.total,
      activeCount: result.activeCount,
      canceledCount: result.canceledCount,
      limit: result.limit,
      offset: result.offset,
    });
  } catch {
    return membershipsJsonResponse(
      requestId,
      { success: false, error: 'Something went wrong' },
      { status: 500 }
    );
  }
}
