/**
 * Rate limits for public profile–related HTTP handlers (quote intake, view counts, profile API).
 *
 * **Production:** set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (Upstash Redis)
 * so limits are shared across all serverless isolates.
 *
 * **Without Redis:** an in-process sliding window applies per instance (weaker under scale;
 * still blocks casual abuse and reduces accidental stampedes).
 */

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextRequest, NextResponse } from 'next/server';

import { getClientIp } from './getClientIp';
import { SlidingMemoryLimiter } from './slidingMemoryLimiter';

const MS_HOUR = 60 * 60 * 1000;
const MS_15M = 15 * 60 * 1000;

const memory = new SlidingMemoryLimiter();

let redisSingleton: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redisSingleton !== undefined) {
    return redisSingleton;
  }
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    redisSingleton = null;
    return null;
  }
  redisSingleton = new Redis({ url, token });
  return redisSingleton;
}

function createLimiter(
  cache: { current: Ratelimit | null | undefined },
  prefix: string,
  max: number,
  window: '1 h' | '15 m' | '10 m'
): Ratelimit | null {
  if (cache.current !== undefined) {
    return cache.current;
  }
  const redis = getRedis();
  if (!redis) {
    cache.current = null;
    return null;
  }
  cache.current = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(max, window),
    prefix,
    analytics: false,
  });
  return cache.current;
}

const quoteIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const quoteIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const trackIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const trackIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const profileIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const profileIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const marketplaceSearchIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const calendarFeedIcsIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const calendarFeedIcsIpTokenRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const calendarFeedLinkProbeIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const calendarFeedLinkUserRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const calendarFeedLinkIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const contactFormIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const contactFormEmailRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const signupAttributionUserRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipPortalIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipPortalIpTokenRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipCheckoutIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipCheckoutIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const publicBookingsIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const invoiceCheckoutIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const invoiceCheckoutIpCodeRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const appointmentHubIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const appointmentHubIpCodeRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const appointmentHubCheckoutIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const appointmentHubCheckoutIpCodeRl: {
  current: Ratelimit | null | undefined;
} = {
  current: undefined,
};
const publicBookingsIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const bookingCustomerLookupIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const bookingCustomerLookupIpSlugRl: {
  current: Ratelimit | null | undefined;
} = {
  current: undefined,
};
const membershipManageLinkIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipManageLinkEmailRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipManageLinkIpSlugRl: { current: Ratelimit | null | undefined } =
  {
    current: undefined,
  };
const membershipVisitIpRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};
const membershipVisitIpSlugRl: { current: Ratelimit | null | undefined } = {
  current: undefined,
};

async function flushPending(result: { pending?: Promise<unknown> }) {
  try {
    if (result.pending) await result.pending;
  } catch {
    // analytics / background — ignore
  }
}

async function consume(
  limiter: Ratelimit | null,
  id: string,
  memMax: number,
  memWindowMs: number
): Promise<{ ok: boolean; reset: number }> {
  if (limiter) {
    const out = await limiter.limit(id);
    await flushPending(out);
    return { ok: out.success, reset: out.reset };
  }
  const m = memory.allow(`rl:${id}`, memMax, memWindowMs);
  return { ok: m.success, reset: m.reset };
}

function tooManyRequests(resetMs: number): NextResponse {
  const retryAfterSec = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
  return NextResponse.json(
    {
      success: false,
      error: 'Too many requests. Please try again in a few minutes.',
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSec),
        'Cache-Control': 'no-store',
      },
    }
  );
}

function safeSlugSegment(slug: string): string {
  return slug.trim().slice(0, 128) || 'invalid';
}

function safeFeedTokenSegment(token: string): string {
  return token.trim().slice(0, 128) || 'invalid';
}

function safeUserIdSegment(userId: string): string {
  return userId.trim().slice(0, 128) || 'invalid';
}

/** POST /api/public/quote-request — strict (bots, spam to one business). */
export async function assertPublicQuoteRequestRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(quoteIpRl, 'public_api:quote:ip', 45, '1 h');
  const r1 = await consume(ipLimiter, `ip:${ip}`, 45, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    quoteIpSlugRl,
    'public_api:quote:ipslug',
    10,
    '1 h'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 10, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/** POST /api/analytics/track-view — generous for real visitors, bounded for abuse. */
export async function assertPublicTrackViewRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(trackIpRl, 'public_api:track:ip', 400, '1 h');
  const r1 = await consume(ipLimiter, `ip:${ip}`, 400, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    trackIpSlugRl,
    'public_api:track:ipslug',
    120,
    '15 m'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 120, MS_15M);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/** GET /api/public/profile/[slug] — read-heavy; throttle scraping. */
export async function assertPublicProfileGetRateLimits(
  request: NextRequest,
  slug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const s = safeSlugSegment(slug);

  const ipLimiter = createLimiter(
    profileIpRl,
    'public_api:profile:ip',
    360,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 360, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    profileIpSlugRl,
    'public_api:profile:ipslug',
    150,
    '15 m'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${s}`, 150, MS_15M);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/** GET /api/public/marketplace/search — public discovery; throttle scraping. */
export async function assertPublicMarketplaceSearchRateLimit(
  request: NextRequest
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const limiter = createLimiter(
    marketplaceSearchIpRl,
    'public_api:marketplace_search:ip',
    240,
    '1 h'
  );
  const result = await consume(limiter, `ip:${ip}`, 240, MS_HOUR);
  return result.ok ? null : tooManyRequests(result.reset);
}

/**
 * GET /api/calendar/feed/[token] — public ICS; calendar apps poll on their own schedule.
 * Per IP + per (IP + token) to cap scraping and hammering one feed URL.
 */
export async function assertCalendarFeedIcsRateLimits(
  request: NextRequest,
  feedToken: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const t = safeFeedTokenSegment(feedToken);

  const ipLimiter = createLimiter(
    calendarFeedIcsIpRl,
    'public_api:cal_feed_ics:ip',
    300,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 300, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const comboLimiter = createLimiter(
    calendarFeedIcsIpTokenRl,
    'public_api:cal_feed_ics:iptoken',
    120,
    '15 m'
  );
  const r2 = await consume(comboLimiter, `ip:${ip}:t:${t}`, 120, MS_15M);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * GET /api/calendar/feed/link — caps anonymous traffic before Supabase auth (shared NAT caveat).
 */
export async function assertCalendarFeedLinkProbeRateLimits(
  request: NextRequest
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const probeLimiter = createLimiter(
    calendarFeedLinkProbeIpRl,
    'public_api:cal_feed_link:probe_ip',
    180,
    '1 h'
  );
  const r = await consume(probeLimiter, `ip:${ip}`, 180, MS_HOUR);
  if (!r.ok) return tooManyRequests(r.reset);
  return null;
}

/**
 * GET /api/calendar/feed/link — after session is valid; limits token regeneration / DB reads.
 */
export async function assertCalendarFeedLinkRateLimits(
  request: NextRequest,
  userId: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const uid = safeUserIdSegment(userId);

  const userLimiter = createLimiter(
    calendarFeedLinkUserRl,
    'public_api:cal_feed_link:user',
    45,
    '1 h'
  );
  const r1 = await consume(userLimiter, `user:${uid}`, 45, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const ipLimiter = createLimiter(
    calendarFeedLinkIpRl,
    'public_api:cal_feed_link:ip',
    120,
    '1 h'
  );
  const r2 = await consume(ipLimiter, `ip:${ip}`, 120, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

function safeEmailSegment(email: string): string {
  return email.trim().toLowerCase().slice(0, 254) || 'invalid';
}

/** POST /api/contact — public support form (per IP + per submitter email). */
export async function assertContactFormRateLimits(
  request: NextRequest,
  submitterEmail: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const emailKey = safeEmailSegment(submitterEmail);

  const ipLimiter = createLimiter(
    contactFormIpRl,
    'public_api:contact:ip',
    8,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 8, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const emailLimiter = createLimiter(
    contactFormEmailRl,
    'public_api:contact:email',
    5,
    '1 h'
  );
  const r2 = await consume(emailLimiter, `email:${emailKey}`, 5, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/** POST /api/attribution/signup — write-once; bounded retries per user. */
export async function assertSignupAttributionRateLimits(
  request: NextRequest,
  userId: string
): Promise<NextResponse | null> {
  const uid = safeUserIdSegment(userId);

  const userLimiter = createLimiter(
    signupAttributionUserRl,
    'public_api:signup_attr:user',
    20,
    '1 h'
  );
  const r1 = await consume(userLimiter, `user:${uid}`, 20, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  return null;
}

/**
 * GET /api/public/memberships/portal — signed manage links open Stripe portal sessions.
 * Cap brute-force / link spraying (per IP + per IP+token prefix).
 */
export async function assertPublicMembershipPortalRateLimits(
  request: NextRequest,
  token: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const t = safeFeedTokenSegment(token);

  const ipLimiter = createLimiter(
    membershipPortalIpRl,
    'public_api:membership_portal:ip',
    30,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 30, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const comboLimiter = createLimiter(
    membershipPortalIpTokenRl,
    'public_api:membership_portal:iptoken',
    12,
    '1 h'
  );
  const r2 = await consume(comboLimiter, `ip:${ip}:t:${t}`, 12, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * POST /api/public/memberships/checkout — creates Connect Checkout sessions.
 * Strict per IP + per IP+slug (cost / abuse surface).
 */
export async function assertPublicMembershipCheckoutRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(
    membershipCheckoutIpRl,
    'public_api:membership_checkout:ip',
    40,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 40, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    membershipCheckoutIpSlugRl,
    'public_api:membership_checkout:ipslug',
    12,
    '1 h'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 12, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * POST /api/public/memberships/manage-link — emails a manage/cancel link (cost).
 * Strict per IP, per email, and per IP+slug.
 */
export async function assertPublicMembershipManageLinkRateLimits(
  request: NextRequest,
  businessSlug: string,
  email: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);
  const emailKey = safeEmailSegment(email);

  const ipLimiter = createLimiter(
    membershipManageLinkIpRl,
    'public_api:membership_manage_link:ip',
    8,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 8, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const emailLimiter = createLimiter(
    membershipManageLinkEmailRl,
    'public_api:membership_manage_link:email',
    3,
    '1 h'
  );
  const r2 = await consume(emailLimiter, `email:${emailKey}`, 3, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  const slugLimiter = createLimiter(
    membershipManageLinkIpSlugRl,
    'public_api:membership_manage_link:ipslug',
    6,
    '1 h'
  );
  const r3 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 6, MS_HOUR);
  if (!r3.ok) return tooManyRequests(r3.reset);

  return null;
}

/**
 * POST /api/public/memberships/visit — creates a period visit booking.
 * Bound volume per IP and per IP+slug.
 */
export async function assertPublicMembershipVisitRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(
    membershipVisitIpRl,
    'public_api:membership_visit:ip',
    30,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 30, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    membershipVisitIpSlugRl,
    'public_api:membership_visit:ipslug',
    12,
    '1 h'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 12, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * POST /api/public/bookings — writes + may send SMS (cost).
 * Bound volume per IP and per targeted business slug.
 */
export async function assertPublicBookingsRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(
    publicBookingsIpRl,
    'public_api:bookings:ip',
    40,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 40, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    publicBookingsIpSlugRl,
    'public_api:bookings:ipslug',
    15,
    '1 h'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 15, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * GET /api/public/bookings/returning-customer — returns contact details for a
 * phone that already belongs to this business. Keep it tighter than profile reads.
 */
export async function assertPublicBookingCustomerLookupRateLimits(
  request: NextRequest,
  businessSlug: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const slug = safeSlugSegment(businessSlug);

  const ipLimiter = createLimiter(
    bookingCustomerLookupIpRl,
    'public_api:booking_customer_lookup:ip',
    40,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 40, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const slugLimiter = createLimiter(
    bookingCustomerLookupIpSlugRl,
    'public_api:booking_customer_lookup:ipslug',
    20,
    '1 h'
  );
  const r2 = await consume(slugLimiter, `ip:${ip}:slug:${slug}`, 20, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * POST /api/public/invoices/checkout — creates a Connect Checkout session.
 */
export async function assertPublicInvoiceCheckoutRateLimits(
  request: NextRequest,
  shortCode: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const code = safeSlugSegment(shortCode);

  const ipLimiter = createLimiter(
    invoiceCheckoutIpRl,
    'public_api:invoice_checkout:ip',
    30,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${ip}`, 30, MS_HOUR);
  if (!r1.ok) return tooManyRequests(r1.reset);

  const codeLimiter = createLimiter(
    invoiceCheckoutIpCodeRl,
    'public_api:invoice_checkout:ipcode',
    8,
    '1 h'
  );
  const r2 = await consume(codeLimiter, `ip:${ip}:code:${code}`, 8, MS_HOUR);
  if (!r2.ok) return tooManyRequests(r2.reset);

  return null;
}

/**
 * POST /api/public/appointment-hub/checkout — creates a Connect Checkout session.
 */
export async function assertPublicAppointmentHubCheckoutRateLimits(
  ip: string,
  code: string
): Promise<boolean> {
  const safeIp = ip.trim() || 'unknown';
  const safeCode = safeSlugSegment(code);

  const ipLimiter = createLimiter(
    appointmentHubCheckoutIpRl,
    'public_api:appointment_hub_checkout:ip',
    30,
    '1 h'
  );
  const r1 = await consume(ipLimiter, `ip:${safeIp}`, 30, MS_HOUR);
  if (!r1.ok) return true;

  const codeLimiter = createLimiter(
    appointmentHubCheckoutIpCodeRl,
    'public_api:appointment_hub_checkout:ipcode',
    8,
    '1 h'
  );
  const r2 = await consume(
    codeLimiter,
    `ip:${safeIp}:code:${safeCode}`,
    8,
    MS_HOUR
  );
  if (!r2.ok) return true;

  return false;
}

/** Public appointment hub page and review submit — throttle code probing. */
export async function assertPublicAppointmentHubRateLimits(
  ip: string,
  code: string
): Promise<boolean> {
  const safeIp = ip.trim() || 'unknown';
  const safeCode = safeSlugSegment(code);

  const ipLimiter = createLimiter(
    appointmentHubIpRl,
    'public_api:appointment_hub:ip',
    120,
    '15 m'
  );
  const r1 = await consume(ipLimiter, `ip:${safeIp}`, 120, MS_15M);
  if (!r1.ok) return true;

  const codeLimiter = createLimiter(
    appointmentHubIpCodeRl,
    'public_api:appointment_hub:ipcode',
    40,
    '15 m'
  );
  const r2 = await consume(
    codeLimiter,
    `ip:${safeIp}:code:${safeCode}`,
    40,
    MS_15M
  );
  return !r2.ok;
}

/** Reject oversized JSON bodies before parsing (quote request payloads). */
export function assertReasonableJsonBodySize(
  request: NextRequest,
  maxBytes: number
): NextResponse | null {
  const raw = request.headers.get('content-length');
  if (!raw) return null;
  const n = parseInt(raw, 10);
  if (Number.isFinite(n) && n > maxBytes) {
    return NextResponse.json(
      { success: false, error: 'Request body too large' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return null;
}
