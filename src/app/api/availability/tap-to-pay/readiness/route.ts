/**
 * GET /api/availability/tap-to-pay/readiness
 *
 * Shop owner or an active teammate with bookings.run.
 * 200 { ready, stripeAccountId, terminalLocationId, merchantDisplayName }
 */

import { loadTapToPayReadiness } from '@/features/availability/booking/server/loadTapToPayReadiness';
import { resolveTapToPayShopAuth } from '@/features/availability/booking/server/resolveTapToPayShopAuth';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const auth = await resolveTapToPayShopAuth(request);
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.httpStatus }
      );
    }

    const readiness = await loadTapToPayReadiness({
      businessId: auth.business.id,
      merchantDisplayName: auth.business.business_name?.trim() || 'Business',
    });
    if (!readiness.ok) {
      return NextResponse.json(
        { success: false, error: readiness.error },
        { status: readiness.httpStatus }
      );
    }

    return NextResponse.json(readiness.body);
  } catch (e) {
    console.error('[tap-to-pay:readiness]', e);
    return NextResponse.json(
      { success: false, error: 'Could not load payment account.' },
      { status: 500 }
    );
  }
}
