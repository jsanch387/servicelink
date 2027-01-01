import { ensureReviewInviteRecordIfEligible } from '@/features/reviews/server/ensureReviewInviteRecordIfEligible';
import { loadPublicReviewInviteByBookingId } from '@/features/reviews/server/loadPublicReviewInviteByToken';
import { tryResolveGoogleReviewRequestUrl } from '@/features/reviews/server/resolveReviewRequestForBusiness';
import { submitPublicReviewFromContext } from '@/features/reviews/server/submitPublicReview';
import { normalizeReviewBodyForDb } from '@/features/reviews/server/validateSubmitReviewBody';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isAppointmentHubCode } from '../utils/appointmentHubCode';

export async function submitAppointmentHubReview(
  admin: SupabaseClient,
  input: { code: string; rating: number; body: string }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const code = input.code.trim();
  if (!isAppointmentHubCode(code)) {
    return { ok: false, status: 404, error: 'Appointment not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const { data: link } = await db
    .from('appointment_hub_links')
    .select('visit_id')
    .eq('code', code)
    .maybeSingle();

  const visitId =
    typeof link?.visit_id === 'string' ? link.visit_id.trim() : '';
  if (!visitId) {
    return { ok: false, status: 404, error: 'Appointment not found' };
  }

  const { data: jobRows } = await db
    .from('bookings')
    .select('id, business_id, customer_id, status, job_status, visit_job_index')
    .eq('visit_id', visitId)
    .order('visit_job_index', { ascending: true });

  const jobs = (jobRows ?? []) as {
    id: string;
    business_id: string;
    customer_id: string | null;
    status: string | null;
    job_status: string | null;
  }[];
  const primary = jobs[0];
  if (!primary?.id) {
    return { ok: false, status: 404, error: 'Appointment not found' };
  }

  const completed =
    jobs.every(job => job.status === 'completed') ||
    jobs.every(job => job.job_status === 'completed');
  if (!completed) {
    return {
      ok: false,
      status: 409,
      error: 'Reviews open after the appointment is complete',
    };
  }

  const googleUrl = await tryResolveGoogleReviewRequestUrl(primary.business_id);
  if (googleUrl) {
    return {
      ok: false,
      status: 409,
      error: 'This shop asks for Google reviews',
    };
  }

  let loaded = await loadPublicReviewInviteByBookingId(admin, primary.id);
  if (!loaded.ok && loaded.reason === 'not_found') {
    const ensured = await ensureReviewInviteRecordIfEligible(admin, {
      id: primary.id,
      business_id: primary.business_id,
      customer_id: primary.customer_id ?? '',
    });
    if (!ensured.ok) {
      return { ok: false, status: 500, error: 'Could not start this review' };
    }
    if (ensured.skipped && ensured.reason === 'customer_already_reviewed') {
      return {
        ok: false,
        status: 409,
        error: 'You already submitted a review for this visit',
      };
    }
    loaded = await loadPublicReviewInviteByBookingId(admin, primary.id);
  }

  if (!loaded.ok) {
    const status =
      loaded.reason === 'already_submitted'
        ? 409
        : loaded.reason === 'expired'
          ? 410
          : 404;
    const error =
      loaded.reason === 'already_submitted'
        ? 'You already submitted a review for this visit'
        : loaded.reason === 'expired'
          ? 'This review link has expired'
          : 'Review is not available for this appointment';
    return { ok: false, status, error };
  }

  return submitPublicReviewFromContext(admin, loaded.context, {
    rating: input.rating,
    body: normalizeReviewBodyForDb(input.body),
  });
}
