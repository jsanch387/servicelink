import { getPublicReviewPath } from '@/constants/routes';
import { getAppBaseUrl } from '@/features/email/services/resendClient';
import { fetchGoogleLocationReviewLink } from '@/features/reviews/google-connect/server/fetchGoogleLocationReviewLink';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingRow } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import { ensureReviewInviteRecordIfEligible } from './ensureReviewInviteRecordIfEligible';
import {
  getReviewRequestDestination,
  type ReviewRequestDestination,
} from './reviewRequestDestination';

export type ResolvedReviewRequest =
  | {
      ok: true;
      skipped: false;
      kind: 'google';
      destination: 'google';
      url: string;
    }
  | {
      ok: true;
      skipped: false;
      kind: 'servicelink';
      destination: 'servicelink';
      url: string;
      inviteId: string;
      rawReviewToken: string;
      reusedExisting: boolean;
    }
  | {
      ok: true;
      skipped: true;
      reason: string;
      destination: ReviewRequestDestination;
    }
  | { ok: false; error: string };

function publicUrlForToken(rawToken: string): string {
  return `${getAppBaseUrl()}${getPublicReviewPath(rawToken)}`;
}

/**
 * Live preference + connection check for a Google leave-a-review URL.
 * Returns null when destination is ServiceLink, Google is unavailable, or the
 * listing has no review link — callers should fall back to ServiceLink.
 */
export async function tryResolveGoogleReviewRequestUrl(
  businessId: string
): Promise<string | null> {
  const trimmed = businessId.trim();
  if (!trimmed) return null;

  const preference = await getReviewRequestDestination(trimmed);
  if (!preference.ok || preference.destination !== 'google') {
    return null;
  }

  const link = await fetchGoogleLocationReviewLink(trimmed);
  if (!link.ok) {
    console.warn('[reviews] google review link unavailable; falling back', {
      businessId: trimmed,
      status: link.status,
      error: link.error,
    });
    return null;
  }

  const url = link.link.reviewUrl?.trim() || '';
  return url || null;
}

/**
 * Resolve the customer-facing review URL at ask-time (job complete / receipt).
 *
 * Preference is read live from `business_profiles.review_request_destination`.
 * Google only wins when the business is still connected and Google returns a
 * leave-a-review URL; otherwise we mint/reuse a ServiceLink invite.
 *
 * Never mints `review_invites` when serving a Google URL.
 */
export async function resolveReviewRequestForBusiness(
  admin: SupabaseClient,
  input: {
    businessId: string;
    customerId: string | null | undefined;
    bookingId: string | null | undefined;
  }
): Promise<ResolvedReviewRequest> {
  const businessId = input.businessId.trim();
  if (!businessId) {
    return { ok: false, error: 'businessId is required' };
  }

  const googleUrl = await tryResolveGoogleReviewRequestUrl(businessId);
  if (googleUrl) {
    return {
      ok: true,
      skipped: false,
      kind: 'google',
      destination: 'google',
      url: googleUrl,
    };
  }

  const booking = {
    id: input.bookingId?.trim() ?? '',
    business_id: businessId,
    customer_id: input.customerId?.trim() ?? '',
  } satisfies Pick<BookingRow, 'id' | 'business_id' | 'customer_id'>;

  const record = await ensureReviewInviteRecordIfEligible(admin, booking);
  if (!record.ok) {
    return { ok: false, error: record.error };
  }
  if (record.skipped) {
    return {
      ok: true,
      skipped: true,
      reason: record.reason,
      destination: 'servicelink',
    };
  }

  return {
    ok: true,
    skipped: false,
    kind: 'servicelink',
    destination: 'servicelink',
    url: publicUrlForToken(record.rawReviewToken),
    inviteId: record.inviteId,
    rawReviewToken: record.rawReviewToken,
    reusedExisting: record.reusedExisting,
  };
}
