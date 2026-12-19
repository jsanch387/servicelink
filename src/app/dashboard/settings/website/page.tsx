import { ROUTES } from '@/constants/routes';
import { OnYourWebsitePage } from '@/features/website-embed';
import { getOnboardingState } from '@/features/onboarding/utils/onboardingHelpers';
import { requireDashboardPageAccess } from '@/features/team/server/requireDashboardPageAccess';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DashboardWebsiteEmbedPage() {
  const { supabase, user } = await requireDashboardPageAccess('team.manage');
  const stateResult = await getOnboardingState(user.id, supabase);
  if (!stateResult.success || stateResult.data?.status !== 'completed') {
    redirect(ROUTES.DASHBOARD.MAIN);
  }

  const businessProfile = stateResult.data?.businessProfile;
  if (!businessProfile) {
    redirect(ROUTES.DASHBOARD.MAIN);
  }

  const { data } = await supabase
    .from('business_profiles')
    .select('business_slug, business_name')
    .eq('id', businessProfile.id)
    .maybeSingle();

  const slugRow = data as {
    business_slug: string | null;
    business_name: string | null;
  } | null;

  const slug =
    typeof slugRow?.business_slug === 'string'
      ? slugRow.business_slug.trim()
      : '';
  const businessName =
    (typeof slugRow?.business_name === 'string' &&
      slugRow.business_name.trim()) ||
    businessProfile.business_name ||
    'Your shop';

  return <OnYourWebsitePage businessName={businessName} slug={slug || null} />;
}
