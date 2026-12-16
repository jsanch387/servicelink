/**
 * POST /api/availability/bookings/[id]/tap-to-pay/intent
 *
 * Creates a Stripe PaymentIntent for Tap to Pay on the Complete sheet.
 * Contract: docs/contracts/mobile-booking-tap-to-pay.md
 */

import { createBookingTapToPayIntent } from '@/features/availability/booking/server/createBookingTapToPayIntent';
import { parseTapToPayIntentBody } from '@/features/availability/booking/server/parseTapToPayIntentBody';
import {
  computeTapToPayAmountDue,
  resolveTapToPayBookingContext,
} from '@/features/availability/booking/server/resolveTapToPayBookingContext';
import { resolveTapToPayShopAuth } from '@/features/availability/booking/server/resolveTapToPayShopAuth';
import { ensureTerminalLocation } from '@/features/payments/server/ensureTerminalLocation';
import {
  assertOwnerTapToPayIntentRateLimits,
  TAP_TO_PAY_RATE_LIMIT_ERROR,
} from '@/server/rateLimit/ownerTapToPayRateLimit';
import { NextRequest, NextResponse } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const bookingId = id?.trim();
    if (!bookingId) {
      return NextResponse.json(
        { success: false, error: 'Booking ID required' },
        { status: 400 }
      );
    }

    const auth = await resolveTapToPayShopAuth(request);
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.httpStatus }
      );
    }

    const rate = await assertOwnerTapToPayIntentRateLimits(
      request,
      auth.user.id
    );
    if (!rate.ok) {
      return NextResponse.json(
        { success: false, error: TAP_TO_PAY_RATE_LIMIT_ERROR },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSec) },
        }
      );
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsed = parseTapToPayIntentBody(rawBody);
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400 }
      );
    }

    const ctxResult = await resolveTapToPayBookingContext({
      supabase: auth.supabase,
      bookingId,
      businessId: auth.business.id,
      access: auth.access,
    });
    if (!ctxResult.ok) {
      return NextResponse.json(
        { success: false, error: ctxResult.reject.error },
        { status: ctxResult.reject.httpStatus }
      );
    }

    const amountDue = computeTapToPayAmountDue(
      ctxResult.ctx,
      parsed.body.sessionFees
    );
    if (amountDue.amountDueCents <= 0) {
      return NextResponse.json(
        { success: false, error: 'Nothing to collect for this booking.' },
        { status: 400 }
      );
    }

    const chargeCents = amountDue.amountDueCents + parsed.body.tipCents;

    const terminalResult = await ensureTerminalLocation({
      supabase: auth.supabase,
      businessId: auth.business.id,
    });
    if (!terminalResult.ok) {
      return NextResponse.json(
        { success: false, error: terminalResult.error },
        { status: terminalResult.httpStatus }
      );
    }

    if (terminalResult.stripeAccountId !== ctxResult.ctx.stripeAccountId) {
      console.error('[tap-to-pay:intent] stripe account mismatch', {
        bookingId,
        ctxAccountId: ctxResult.ctx.stripeAccountId,
        terminalAccountId: terminalResult.stripeAccountId,
      });
      return NextResponse.json(
        {
          success: false,
          error: "Couldn't start Tap to Pay. Try again or mark as paid.",
        },
        { status: 500 }
      );
    }

    const intentResult = await createBookingTapToPayIntent({
      ctx: ctxResult.ctx,
      sessionFees: parsed.body.sessionFees,
      amountCents: chargeCents,
      tipCents: parsed.body.tipCents,
    });
    if (!intentResult.ok) {
      return NextResponse.json(
        { success: false, error: intentResult.error },
        { status: intentResult.httpStatus }
      );
    }

    return NextResponse.json({
      success: true,
      paymentIntentId: intentResult.paymentIntentId,
      clientSecret: intentResult.clientSecret,
      amountCents: intentResult.amountCents,
      tipCents: parsed.body.tipCents,
      currency: intentResult.currency,
      terminalLocationId: terminalResult.terminalLocationId,
      stripeAccountId: ctxResult.ctx.stripeAccountId,
      merchantDisplayName: terminalResult.merchantDisplayName,
    });
  } catch (e) {
    console.error('[tap-to-pay:intent]', e);
    return NextResponse.json(
      {
        success: false,
        error: "Couldn't start Tap to Pay. Try again or mark as paid.",
      },
      { status: 500 }
    );
  }
}
