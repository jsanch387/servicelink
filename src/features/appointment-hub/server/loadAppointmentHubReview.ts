import { tryResolveGoogleReviewRequestUrl } from '@/features/reviews/server/resolveReviewRequestForBusiness';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function loadAppointmentHubReview(
  admin: SupabaseClient,
  input: {
    businessId: string;
    bookingId: string;
    customerId: string | null;
    completed: boolean;
    remainingCents: number;
  }
): Promise<{
  reviewKind: 'servicelink' | 'google' | null;
  googleReviewUrl: string | null;
  reviewSubmitted: boolean;
}> {
  const empty = {
    reviewKind: null,
    googleReviewUrl: null,
    reviewSubmitted: false,
  };
  if (!input.completed || input.remainingCents > 0) return empty;

  const googleUrl = await tryResolveGoogleReviewRequestUrl(input.businessId);
  if (googleUrl) {
    return {
      reviewKind: 'google',
      googleReviewUrl: googleUrl,
      reviewSubmitted: false,
    };
  }

  const customerId = input.customerId?.trim() ?? '';
  if (customerId) {
    const { data: existingReview } = await admin
      .from('reviews')
      .select('id')
      .eq('business_id', input.businessId)
      .eq('customer_id', customerId)
      .limit(1)
      .maybeSingle();
    if (existingReview?.id) {
      return {
        reviewKind: 'servicelink',
        googleReviewUrl: null,
        reviewSubmitted: true,
      };
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: invite } = await (admin as any)
    .from('review_invites')
    .select('status')
    .eq('booking_id', input.bookingId)
    .maybeSingle();

  if (invite?.status === 'submitted') {
    return {
      reviewKind: 'servicelink',
      googleReviewUrl: null,
      reviewSubmitted: true,
    };
  }

  return {
    reviewKind: 'servicelink',
    googleReviewUrl: null,
    reviewSubmitted: false,
  };
}
