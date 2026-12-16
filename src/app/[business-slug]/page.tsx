/**
 * Public Business Profile Page
 *
 * Handles URLs like: myservicelink.app/johns-plumbing
 * Fetches business profile by slug and displays it publicly
 */

import { StructuredData } from '@/components/shared';
import { publicSpecialtyLabels } from '@/constants/businessSpecialties';
import { MARKETING_IMAGES } from '@/constants/marketingImages';
import { ViewTracker } from '@/features/analytics';
import { publicBookingV2EnabledForOwner } from '@/features/booking-v2/server/publicBookingV2Access';
import { PublicBusinessProfileView } from '@/features/business-profile/components/PublicBusinessProfileView';
import { PublicProfileLandingScrollReset } from '@/features/business-profile/components/PublicProfileLandingScrollReset';
import { isPublicBusinessSlugVisible } from '@/features/business-profile/server/publicBusinessSlugVisibility';
import {
  getProfileCoverDisplaySrc,
  getProfileLogoDisplaySrc,
} from '@/features/business-profile/utils/workPhotoSrc';
import { loadPrimaryServiceArea } from '@/features/business-profile/server/loadPrimaryServiceArea';
import {
  generatePublicProfileShareDescription,
  generatePublicProfileShareTitle,
  resolvePublicProfileTradeLine,
} from '@/features/business-profile/utils/publicProfileShareCopy';
import {
  formatServiceCoverageLabel,
  toPublicServiceCoverage,
} from '@/features/business-profile/utils/primaryServiceArea';
import { CompleteBusinessProfile } from '@/features/business-profile/types/businessProfile';
import { resolvePublicBookingFreeTierGate } from '@/features/availability/booking/server/publicBookingFreeTierCap';
import {
  loadPublicReviewSummary,
  publicReviewSummaryFromLoadResult,
} from '@/features/reviews';
import { countPublicGoogleReviews } from '@/features/reviews/google-connect/server/loadGoogleReviews';
import { loadPublicActiveSale } from '@/features/marketing/server/loadPublicActiveSale';
import { MediaService } from '@/features/media';
import {
  isProAccess,
  isProAccessForPublicQuoteRequests,
} from '@/features/pricing';
import { sortServicesForDisplay } from '@/features/services/categories/utils/sortServicesForDisplay';
import type { ServiceCategoryRow } from '@/features/services/categories/types/serviceCategories';
import type { ServiceRow } from '@/features/services/types/services';
import type { OwnerSubscriptionFieldsForPortfolio } from '@/features/pricing/utils/maxPortfolioImagesForSubscription';
import { PublicMembershipSubscribeSuccessReturn } from '@/features/subscriptions/components/PublicMembershipSubscribeSuccessReturn';
import { hasPublicMembershipPlans } from '@/features/subscriptions/server/hasPublicMembershipPlans';
import { loadPublicMembershipPlans } from '@/features/subscriptions/server/loadPublicMembershipPlans';
import {
  BOOKING_FLOW_LOCALE_COOKIE_NAME,
  normalizePublicBookingOfferedLocales,
  resolvePublicBookingFlowLocale,
} from '@/libs/bookingFlowLocale';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { createSupabaseServerClient } from '@/libs/supabase/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { preload } from 'react-dom';

function firstSearchParam(
  value: string | string[] | undefined
): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

// Enable static generation with revalidation for better performance
export const revalidate = 60; // Revalidate every 60 seconds

interface PublicProfilePageProps {
  params: Promise<{
    'business-slug': string;
  }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

type PublicBusinessProfileRow = {
  id: string;
  business_name: string;
  business_type: string | null;
  specialties?: string[] | null;
  service_area: string | null;
  bio: string | null;
  logo_path: string | null;
  banner_path: string | null;
  phone_number_call?: string | null;
  [key: string]: unknown;
};

async function fetchBusinessProfileBySlug(
  slug: string
): Promise<CompleteBusinessProfile | null> {
  try {
    const supabase = await createSupabaseServerClient();

    // Get business profile by slug
    const { data: profileData, error: profileError } = await supabase
      .from('business_profiles')
      .select('*')
      .eq('business_slug', slug)
      .single();

    if (profileError || !profileData) {
      return null;
    }

    const profile = profileData as PublicBusinessProfileRow;

    // Services on first paint; gallery images load when the Gallery tab opens.
    const [servicesResult, categoriesResult] = await Promise.all([
      supabase
        .from('business_services')
        .select('*')
        .eq('business_id', profile.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
      supabase
        .from('service_categories')
        .select('*')
        .eq('business_id', profile.id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    const services = sortServicesForDisplay(
      (servicesResult.data ?? []) as ServiceRow[],
      (categoriesResult.data ?? []) as ServiceCategoryRow[]
    );
    const serviceCategories = (categoriesResult.data ??
      []) as ServiceCategoryRow[];

    // Add logo and banner URLs if they exist
    const logoUrl = profile.logo_path
      ? MediaService.getPublicUrl(profile.logo_path, false)
      : null;
    const bannerUrl = profile.banner_path
      ? MediaService.getPublicUrl(profile.banner_path, false)
      : null;

    // Construct complete business profile
    const completeProfile = {
      ...profile,
      services,
      serviceCategories,
      images: [],
      logo_url: logoUrl,
      cover_image_url: bannerUrl,
    } as unknown as CompleteBusinessProfile;

    return completeProfile;
  } catch (error) {
    console.error('❌ [PublicProfile] Error fetching profile:', error);
    return null;
  }
}

export default async function PublicProfilePage({
  params,
  searchParams,
}: PublicProfilePageProps) {
  const { 'business-slug': slug } = await params;
  const sp = (await searchParams) ?? {};
  const langParam = firstSearchParam(sp.lang);
  const membershipCheckout = firstSearchParam(sp.membershipCheckout)?.trim();
  const membershipPlanId = firstSearchParam(sp.planId)?.trim() || null;
  const membershipPriceId = firstSearchParam(sp.priceId)?.trim() || null;
  const initialTabParam = firstSearchParam(sp.tab)?.trim();
  const initialTab =
    initialTabParam === 'subscriptions' ? 'subscriptions' : undefined;

  const adminGate = createSupabaseAdminClient();
  const [isVisible, businessProfile] = await Promise.all([
    isPublicBusinessSlugVisible(adminGate, slug),
    fetchBusinessProfileBySlug(slug),
  ]);

  if (!isVisible || !businessProfile) {
    notFound();
  }

  const cookieStore = await cookies();
  const bookingFlowLocale = resolvePublicBookingFlowLocale({
    offeredLocales: normalizePublicBookingOfferedLocales(
      businessProfile.public_booking_locales
    ),
    businessDefaultLocale: businessProfile.public_booking_default_locale,
    searchParamsLang: langParam,
    cookieValue: cookieStore.get(BOOKING_FLOW_LOCALE_COOKIE_NAME)?.value,
  });

  const profileId = (businessProfile as { profile_id?: string }).profile_id;
  const profileIdForCap =
    (businessProfile as { profile_id?: string | null }).profile_id ?? null;
  const freeBookingsCount =
    (businessProfile as { free_bookings_count?: number | null })
      .free_bookings_count ?? null;

  const [
    ownerProfileResult,
    freeTierGate,
    publicReviewSummaryResult,
    primaryServiceArea,
    useBookingV2,
  ] = await Promise.all([
    profileId
      ? adminGate
          .from('profiles')
          .select(
            'subscription_tier, subscription_current_period_end, subscription_status, stripe_subscription_id, stripe_customer_id'
          )
          .eq('user_id', profileId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    resolvePublicBookingFreeTierGate(adminGate, {
      profileId: profileIdForCap,
      freeBookingsCount,
    }),
    loadPublicReviewSummary(adminGate, businessProfile.id),
    loadPrimaryServiceArea(adminGate, businessProfile.id),
    publicBookingV2EnabledForOwner(adminGate, profileId),
  ]);

  const ownerSubscriptionRow = (ownerProfileResult.data ??
    null) as OwnerSubscriptionFieldsForPortfolio | null;
  const hasPro = isProAccess(
    ownerSubscriptionRow?.subscription_tier,
    ownerSubscriptionRow?.subscription_current_period_end,
    ownerSubscriptionRow?.subscription_status,
    ownerSubscriptionRow?.stripe_subscription_id,
    ownerSubscriptionRow?.stripe_customer_id
  );
  const ownerTier: 'free' | 'pro' = hasPro ? 'pro' : 'free';
  const showVerifiedBadge = hasPro;
  const { reachedFreeCap: publicFreeBookingsCapReached } = freeTierGate;

  const [publicActiveSale, hasPublicSubscriptionPlans] = await Promise.all([
    loadPublicActiveSale(adminGate, businessProfile.id, {
      ownerHasPro: ownerTier === 'pro',
    }),
    hasPublicMembershipPlans(adminGate, businessProfile.id, {
      ownerHasPro: ownerTier === 'pro',
    }),
  ]);

  const displayProfile: CompleteBusinessProfile = businessProfile;

  const showRequestQuoteCta =
    isProAccessForPublicQuoteRequests(
      ownerSubscriptionRow?.subscription_tier,
      ownerSubscriptionRow?.subscription_current_period_end,
      ownerSubscriptionRow?.subscription_status,
      ownerSubscriptionRow?.stripe_subscription_id,
      ownerSubscriptionRow?.stripe_customer_id
    ) && displayProfile.accept_quote_req === true;

  const publicReviewSummary = publicReviewSummaryFromLoadResult(
    publicReviewSummaryResult
  );
  const publicGoogleReviewCount = await countPublicGoogleReviews(
    businessProfile.id
  );
  const publicServiceCoverage = primaryServiceArea
    ? toPublicServiceCoverage(primaryServiceArea)
    : null;

  // Post-Checkout success: render confirmation only (no profile flash).
  if (membershipCheckout === 'success') {
    const publicSubscriptionPlans = await loadPublicMembershipPlans(
      adminGate,
      businessProfile.id,
      { ownerHasPro: ownerTier === 'pro' }
    );
    const successPlan =
      (membershipPlanId
        ? publicSubscriptionPlans.find(p => p.id === membershipPlanId)
        : null) ??
      (publicSubscriptionPlans.length === 1
        ? publicSubscriptionPlans[0]
        : null) ??
      null;

    return (
      <div className="min-h-screen bg-[#0f0f0f]">
        <PublicMembershipSubscribeSuccessReturn
          businessSlug={slug}
          plan={successPlan}
          priceId={membershipPriceId}
          bookingFlowLocale={bookingFlowLocale}
          businessName={displayProfile.business_name}
          langParam={langParam}
        />
      </div>
    );
  }

  const lcpImageSrc = displayProfile.cover_image_url?.trim()
    ? getProfileCoverDisplaySrc(displayProfile.cover_image_url)
    : displayProfile.logo_url?.trim()
      ? getProfileLogoDisplaySrc(displayProfile.logo_url)
      : null;
  if (lcpImageSrc) {
    preload(lcpImageSrc, { as: 'image', fetchPriority: 'high' });
  }

  return (
    <div className="min-h-screen bg-neutral-900 [overflow-anchor:none]">
      <PublicProfileLandingScrollReset />
      {/* View Tracking */}
      <ViewTracker businessSlug={slug} />

      {/* Structured Data for SEO */}
      <StructuredData
        businessProfile={displayProfile}
        slug={slug}
        bookingFlowLocale={bookingFlowLocale}
      />

      <PublicBusinessProfileView
        businessProfile={displayProfile}
        showVerifiedBadge={showVerifiedBadge}
        showRequestQuoteCta={showRequestQuoteCta}
        publicOwnerHasProForPriceOptions={ownerTier === 'pro'}
        publicFreeBookingsCapReached={publicFreeBookingsCapReached}
        bookingFlowLocale={bookingFlowLocale}
        publicReviewSummary={publicReviewSummary}
        publicGoogleReviewCount={publicGoogleReviewCount}
        publicProfileSlug={slug}
        publicActiveSale={publicActiveSale}
        useBookingV2={useBookingV2}
        hasPublicSubscriptionPlans={hasPublicSubscriptionPlans}
        initialTab={initialTab}
        membershipCheckoutCanceled={membershipCheckout === 'cancel'}
        coverageLabel={
          publicServiceCoverage
            ? formatServiceCoverageLabel(
                publicServiceCoverage.city,
                publicServiceCoverage.stateCode,
                publicServiceCoverage.radiusMiles
              )
            : null
        }
      />
    </div>
  );
}

// Generate comprehensive metadata for SEO
export async function generateMetadata({ params }: PublicProfilePageProps) {
  const { 'business-slug': slug } = await params;

  try {
    const adminMeta = createSupabaseAdminClient();
    if (!(await isPublicBusinessSlugVisible(adminMeta, slug))) {
      return {
        title: 'Business Profile Not Found | ServiceLink',
        description: 'The requested business profile could not be found.',
        robots: 'noindex, nofollow',
      };
    }

    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://myservicelink.app'
    ).replace(/\/$/, '');

    // Use a lightweight fetch for metadata (only get what we need)
    const supabase = await createSupabaseServerClient();

    const { data: profileData } = await supabase
      .from('business_profiles')
      .select(
        'business_name, business_type, specialties, service_area, bio, logo_path, banner_path, phone_number_call'
      )
      .eq('business_slug', slug)
      .single();

    if (!profileData) {
      return {
        title: 'Business Profile Not Found | ServiceLink',
        description: 'The requested business profile could not be found.',
        robots: 'noindex, nofollow',
      };
    }

    const profile = profileData as PublicBusinessProfileRow;

    const businessProfile = {
      business_name: profile.business_name,
      business_type: profile.business_type,
      specialties: profile.specialties,
      service_area: profile.service_area,
      bio: profile.bio,
      logo_url: profile.logo_path
        ? MediaService.getPublicUrl(profile.logo_path, false)
        : null,
      cover_image_url: profile.banner_path
        ? MediaService.getPublicUrl(profile.banner_path, false)
        : null,
      phone_number_call: profile.phone_number_call,
    };

    const businessName = businessProfile.business_name;
    const serviceArea = businessProfile.service_area || '';
    const tradeLine = resolvePublicProfileTradeLine({
      businessType: businessProfile.business_type,
      specialties: businessProfile.specialties,
    });
    const title = generatePublicProfileShareTitle({
      businessName,
      tradeLine,
      serviceArea,
    });
    const description = generatePublicProfileShareDescription({
      bio: businessProfile.bio,
      businessName,
      tradeLine,
      serviceArea,
    });
    const specialtyLabels = publicSpecialtyLabels(
      businessProfile.business_type,
      businessProfile.specialties
    );

    const keywords = [
      businessName,
      ...specialtyLabels,
      serviceArea,
      'professional services',
    ]
      .filter(Boolean)
      .join(', ');

    const canonicalUrl = `${siteUrl}/${slug}`;
    const imageAlt = tradeLine
      ? `${businessName} · ${tradeLine}`
      : businessName;
    const shareImage =
      (businessProfile.cover_image_url
        ? getProfileCoverDisplaySrc(businessProfile.cover_image_url)
        : null) ||
      (businessProfile.logo_url
        ? getProfileLogoDisplaySrc(businessProfile.logo_url)
        : null) ||
      MARKETING_IMAGES.brand.logo;

    return {
      title: { absolute: title },
      description,
      keywords,
      canonical: canonicalUrl,
      robots: 'index, follow',
      openGraph: {
        title,
        description,
        url: canonicalUrl,
        siteName: businessName,
        locale: 'en_US',
        type: 'website',
        images: [
          {
            url: shareImage,
            width: 1200,
            height: 630,
            alt: imageAlt,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [shareImage],
      },
      alternates: {
        canonical: canonicalUrl,
      },
      other: {
        'business:contact_data:locality': serviceArea.split(',')[0] || '',
        'business:contact_data:region': serviceArea.split(',')[1]?.trim() || '',
        'business:contact_data:country_name': 'United States',
        'og:business:contact_data:phone_number':
          businessProfile.phone_number_call || '',
      },
    };
  } catch (error) {
    console.error('Error generating metadata:', error);
    return {
      title: 'Business Profile | ServiceLink',
      description: 'Professional business profile on ServiceLink',
      robots: 'noindex, nofollow',
    };
  }
}
