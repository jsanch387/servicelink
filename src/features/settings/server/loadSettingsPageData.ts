import { ROUTES } from '@/constants/routes';
import type { CompleteBusinessProfile } from '@/features/business-profile/types/businessProfile';
import { getOnboardingState } from '@/features/onboarding/utils/onboardingHelpers';
import { isProAccess } from '@/features/pricing';
import { getSubscriptionPriceDisplay } from '@/features/pricing/server/getSubscriptionMonthlyPriceDisplay';
import { refreshProfilePlanFromStripeSubscription } from '@/features/pricing/server/refreshProfilePlanFromStripeSubscription';
import { resolvePlatformBillingAction } from '@/features/pricing/server/resolvePlatformBillingAction';
import { isOwnerEmailAllowedForTeamRollout } from '@/features/team/config/teamRolloutAllowlist';
import { requireDashboardPageAccess } from '@/features/team/server/requireDashboardPageAccess';
import { redirect } from 'next/navigation';
import type { SettingsPageData } from '../types/settingsPageData';

export async function loadSettingsPageData(options?: {
  teamConfirmed?: boolean;
  redirectTeamTab?: boolean;
}): Promise<{
  businessProfile: CompleteBusinessProfile;
  settingsData: SettingsPageData;
}> {
  const { supabase, user } = await requireDashboardPageAccess('team.manage');

  if (
    options?.redirectTeamTab &&
    isOwnerEmailAllowedForTeamRollout(user.email)
  ) {
    redirect(ROUTES.DASHBOARD.TEAM);
  }

  const stateResult = await getOnboardingState(user.id, supabase);
  if (!stateResult.success) {
    redirect('/dashboard');
  }

  const { status, businessProfile } = stateResult.data!;
  if (status !== 'completed' || !businessProfile) {
    redirect('/dashboard');
  }

  const [slugResult, profileResult] = await Promise.all([
    supabase
      .from('business_profiles')
      .select('business_slug, business_link')
      .eq('id', businessProfile.id)
      .single(),
    supabase
      .from('profiles')
      .select(
        'subscription_tier, subscription_current_period_end, subscription_status, stripe_subscription_id, stripe_customer_id, subscription_cancel_at_period_end, subscription_billing_interval, subscription_plan'
      )
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const { data: slugData, error: slugError } = slugResult;
  if (slugError || !slugData) {
    redirect('/dashboard');
  }

  const slug = slugData as {
    business_slug: string | null;
    business_link: string | null;
  };
  const hasSlug = !!(slug.business_slug && slug.business_link);

  let profileRow = profileResult.data as {
    subscription_tier?: string | null;
    subscription_current_period_end?: string | null;
    subscription_status?: string | null;
    stripe_subscription_id?: string | null;
    stripe_customer_id?: string | null;
    subscription_cancel_at_period_end?: boolean | null;
    subscription_billing_interval?: string | null;
    subscription_plan?: string | null;
  } | null;

  if (options?.teamConfirmed) {
    const confirmedSubscriptionId =
      profileRow?.stripe_subscription_id?.trim() ?? '';
    if (confirmedSubscriptionId) {
      await refreshProfilePlanFromStripeSubscription(confirmedSubscriptionId);
      const refreshed = await supabase
        .from('profiles')
        .select(
          'subscription_tier, subscription_current_period_end, subscription_status, stripe_subscription_id, stripe_customer_id, subscription_cancel_at_period_end, subscription_billing_interval, subscription_plan'
        )
        .eq('user_id', user.id)
        .maybeSingle();
      if (refreshed.data) {
        profileRow = refreshed.data as typeof profileRow;
      }
    }
  }

  const hasProAccess = isProAccess(
    profileRow?.subscription_tier,
    profileRow?.subscription_current_period_end,
    profileRow?.subscription_status,
    profileRow?.stripe_subscription_id,
    profileRow?.stripe_customer_id
  );
  const planId = hasProAccess ? ('pro' as const) : ('free' as const);
  const isTeamPlan = profileRow?.subscription_plan === 'team';

  const storedBillingInterval =
    profileRow?.subscription_billing_interval === 'year'
      ? 'year'
      : profileRow?.subscription_billing_interval === 'month'
        ? 'month'
        : null;
  const subscriptionId = profileRow?.stripe_subscription_id?.trim() ?? '';
  const [billingAction, priceDisplay] = await Promise.all([
    resolvePlatformBillingAction({
      stripeCustomerId: profileRow?.stripe_customer_id,
      stripeSubscriptionId: profileRow?.stripe_subscription_id,
      subscriptionStatus: profileRow?.subscription_status,
    }),
    hasProAccess && subscriptionId
      ? getSubscriptionPriceDisplay(subscriptionId)
      : Promise.resolve(null),
  ]);

  let subscriptionMonthlyPrice: string | null = null;
  let subscriptionBillingInterval: 'month' | 'year' | null =
    storedBillingInterval;
  if (priceDisplay) {
    subscriptionMonthlyPrice = priceDisplay.amount ?? null;
    subscriptionBillingInterval =
      storedBillingInterval ?? priceDisplay.interval ?? null;
  }

  const signedInWithGoogle = !(user.identities ?? []).some(
    identity => identity.provider === 'email'
  );

  return {
    businessProfile: businessProfile as unknown as CompleteBusinessProfile,
    settingsData: {
      businessProfile: {
        id: businessProfile.id,
        business_name: businessProfile.business_name,
        business_type: businessProfile.business_type || null,
        service_area: businessProfile.service_area || null,
        bio: businessProfile.bio || null,
        created_at: businessProfile.created_at || '',
        updated_at: businessProfile.updated_at || '',
      },
      slugData: hasSlug
        ? {
            hasSlug: true,
            slug: slug.business_slug ?? undefined,
            fullLink: slug.business_link ?? undefined,
          }
        : { hasSlug: false },
      planId,
      isTeamPlan,
      subscriptionStatus: profileRow?.subscription_status ?? null,
      subscriptionCurrentPeriodEnd:
        profileRow?.subscription_current_period_end ?? null,
      subscriptionCancelAtPeriodEnd:
        profileRow?.subscription_cancel_at_period_end === true,
      subscriptionMonthlyPrice,
      subscriptionBillingInterval,
      billingAction,
      stripeCustomerId: profileRow?.stripe_customer_id ?? null,
      accountEmail: user.email ?? '',
      signedInWithGoogle,
      pendingEmail: user.new_email ?? null,
    },
  };
}
