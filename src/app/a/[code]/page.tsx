import { AppointmentHubPage } from '@/features/appointment-hub/components/AppointmentHubPage';
import { confirmAppointmentHubDepositCheckoutReturn } from '@/features/appointment-hub/server/createAppointmentHubDepositCheckout';
import { loadPublicAppointmentHub } from '@/features/appointment-hub/server/loadPublicAppointmentHub';
import { resolveAppointmentHubView } from '@/features/appointment-hub/utils/resolveAppointmentHubView';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { getClientIpFromHeaders } from '@/server/rateLimit/getClientIp';
import { assertPublicAppointmentHubRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface PublicAppointmentHubPageProps {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ session_id?: string }>;
}

export default async function PublicAppointmentHubRoute({
  params,
  searchParams,
}: PublicAppointmentHubPageProps) {
  const { code } = await params;
  const query = await searchParams;
  const raw = decodeURIComponent(code ?? '').trim();
  if (!raw) notFound();

  const rateLimited = await assertPublicAppointmentHubRateLimits(
    getClientIpFromHeaders(await headers()),
    raw
  );
  if (rateLimited) notFound();

  const admin = createSupabaseAdminClient();
  const sessionId = query.session_id?.trim() ?? '';

  if (sessionId) {
    await confirmAppointmentHubDepositCheckoutReturn(admin, raw, sessionId);
  }

  const model = await loadPublicAppointmentHub(admin, raw);
  if (!model) notFound();

  const view = resolveAppointmentHubView(model);

  return <AppointmentHubPage model={model} view={view} hubCode={raw} />;
}
