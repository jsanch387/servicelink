import { loadPublicGalleryImages } from '@/features/business-profile/server/loadPublicGalleryImages';
import { isPublicBusinessSlugVisible } from '@/features/business-profile/server/publicBusinessSlugVisibility';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { assertPublicProfileGetRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { NextRequest, NextResponse } from 'next/server';

const GALLERY_CACHE_CONTROL =
  'public, max-age=60, s-maxage=60, stale-while-revalidate=300';
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /api/public/profile/[slug]/gallery
 * Portfolio images — fetched when the customer opens the Gallery tab.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const trimmedSlug = slug?.trim();

  if (!trimmedSlug) {
    return NextResponse.json(
      { success: false, error: 'Slug is required' },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const rateLimited = await assertPublicProfileGetRateLimits(
      request,
      trimmedSlug
    );
    if (rateLimited) return rateLimited;

    const admin = createSupabaseAdminClient();
    if (!(await isPublicBusinessSlugVisible(admin, trimmedSlug))) {
      return NextResponse.json(
        { success: false, error: 'Business profile not found' },
        { status: 404, headers: NO_STORE }
      );
    }

    const { data: profileData, error: profileError } = await admin
      .from('business_profiles')
      .select('id')
      .eq('business_slug', trimmedSlug)
      .maybeSingle();
    const businessId = (profileData as { id?: string } | null)?.id?.trim();

    if (profileError || !businessId) {
      return NextResponse.json(
        { success: false, error: 'Business profile not found' },
        { status: 404, headers: NO_STORE }
      );
    }

    const images = await loadPublicGalleryImages(admin, businessId);

    return NextResponse.json(
      { success: true, data: { images } },
      { headers: { 'Cache-Control': GALLERY_CACHE_CONTROL } }
    );
  } catch (err) {
    console.error('[gallery] GET public profile gallery failed', err);
    return NextResponse.json(
      { success: false, error: 'Unexpected server error' },
      { status: 500, headers: NO_STORE }
    );
  }
}
