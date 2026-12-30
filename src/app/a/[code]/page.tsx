import { AppointmentHubPage } from '@/features/appointment-hub/components/AppointmentHubPage';
import {
  applyAppointmentHubPreview,
  isAppointmentHubPreviewEnabled,
  mockAppointmentHubModel,
  parseAppointmentHubPreviewState,
} from '@/features/appointment-hub/server/appointmentHubPreview';
import { confirmAppointmentHubDepositCheckoutReturn } from '@/features/appointment-hub/server/createAppointmentHubDepositCheckout';
import { loadPublicAppointmentHub } from '@/features/appointment-hub/server/loadPublicAppointmentHub';
import { isAppointmentHubPreviewCode } from '@/features/appointment-hub/utils/appointmentHubCode';
import { resolveAppointmentHubView } from '@/features/appointment-hub/utils/resolveAppointmentHubView';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { getClientIpFromHeaders } from '@/server/rateLimit/getClientIp';
import { assertPublicAppointmentHubRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface PublicAppointmentHubPageProps {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ preview?: string; session_id?: string }>;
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

  const previewEnabled = isAppointmentHubPreviewEnabled();
  const previewState = previewEnabled
    ? parseAppointmentHubPreviewState(query.preview)
    : null;
  const admin = createSupabaseAdminClient();
  const sessionId = query.session_id?.trim() ?? '';

  if (sessionId && !isAppointmentHubPreviewCode(raw)) {
    await confirmAppointmentHubDepositCheckoutReturn(admin, raw, sessionId);
  }

  const loaded = isAppointmentHubPreviewCode(raw)
    ? previewEnabled
      ? mockAppointmentHubModel()
      : null
    : await loadPublicAppointmentHub(admin, raw);

  if (!loaded) notFound();

  const model = previewState
    ? applyAppointmentHubPreview(loaded, previewState)
    : loaded;
  const view = resolveAppointmentHubView(model);

  return (
    <AppointmentHubPage
      model={model}
      view={view}
      hubCode={raw}
      previewCode={previewEnabled ? raw : null}
      previewState={previewState}
    />
  );
}
