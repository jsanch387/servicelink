import { createAppointmentHubDepositCheckout } from '@/features/appointment-hub/server/createAppointmentHubDepositCheckout';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { getClientIp } from '@/server/rateLimit/getClientIp';
import { assertPublicAppointmentHubCheckoutRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const raw: unknown = await request.json().catch(() => null);
  const code =
    raw &&
    typeof raw === 'object' &&
    'code' in raw &&
    typeof (raw as { code?: unknown }).code === 'string'
      ? (raw as { code: string }).code.trim()
      : '';

  if (!code) {
    return NextResponse.json(
      { success: false, error: 'Appointment not found.' },
      { status: 400 }
    );
  }

  const limited = await assertPublicAppointmentHubCheckoutRateLimits(
    getClientIp(request),
    code
  );
  if (limited) {
    return NextResponse.json(
      {
        success: false,
        error: 'Too many requests. Please try again in a few minutes.',
      },
      { status: 429 }
    );
  }

  const result = await createAppointmentHubDepositCheckout(
    createSupabaseAdminClient(),
    request,
    code
  );

  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: result.httpStatus }
    );
  }

  if ('alreadyPaid' in result) {
    return NextResponse.json({ success: true, alreadyPaid: true });
  }

  return NextResponse.json({ success: true, url: result.url });
}
