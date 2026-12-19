import { createHmac, timingSafeEqual } from 'crypto';
import {
  isBookingEmbedParam,
  parseWebsiteEmbedInstallMode,
  type WebsiteEmbedInstallMode,
} from '../bookingEmbedQuery';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

type WebsiteEmbedTokenPayload = {
  slug: string;
  mode: WebsiteEmbedInstallMode | null;
  exp: number;
};

function tokenSecret(override?: string): string {
  return (
    override ??
    process.env.SUPABASE_SECRET_KEY?.trim() ??
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ??
    ''
  );
}

function signBody(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('base64url');
}

/** Issued only when the server renders the website booking flow. */
export function signWebsiteEmbedBooking(args: {
  businessSlug: string;
  mode: WebsiteEmbedInstallMode | null;
  secret?: string;
  now?: number;
}): string | null {
  const secret = tokenSecret(args.secret);
  const slug = args.businessSlug.trim().toLowerCase();
  if (!secret || !slug) return null;
  const payload: WebsiteEmbedTokenPayload = {
    slug,
    mode: args.mode,
    exp: (args.now ?? Date.now()) + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  return `${body}.${signBody(body, secret)}`;
}

export function verifyWebsiteEmbedBooking(args: {
  token: unknown;
  businessSlug: string;
  secret?: string;
  now?: number;
}): { ok: true; mode: WebsiteEmbedInstallMode | null } | { ok: false } {
  const secret = tokenSecret(args.secret);
  const slug = args.businessSlug.trim().toLowerCase();
  if (typeof args.token !== 'string' || !secret || !slug) return { ok: false };
  const trimmed = args.token.trim();
  const dot = trimmed.lastIndexOf('.');
  if (dot <= 0 || dot === trimmed.length - 1) return { ok: false };
  const body = trimmed.slice(0, dot);
  const sig = trimmed.slice(dot + 1);
  const expected = signBody(body, secret);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return { ok: false };
  }
  let payload: WebsiteEmbedTokenPayload;
  try {
    payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as WebsiteEmbedTokenPayload;
  } catch {
    return { ok: false };
  }
  if (payload.slug !== slug) return { ok: false };
  if (
    typeof payload.exp !== 'number' ||
    payload.exp < (args.now ?? Date.now())
  ) {
    return { ok: false };
  }
  const mode =
    payload.mode == null ? null : parseWebsiteEmbedInstallMode(payload.mode);
  if (payload.mode != null && !mode) return { ok: false };
  return { ok: true, mode };
}

/**
 * Absent: a normal booking link. Invalid: a token was sent but cannot be
 * trusted. Valid: this booking was opened from the shop's website.
 */
export function readWebsiteEmbedBookingClaim(args: {
  token: unknown;
  businessSlug: string;
  secret?: string;
  now?: number;
}):
  | { status: 'absent' }
  | { status: 'invalid' }
  | { status: 'valid'; mode: WebsiteEmbedInstallMode | null } {
  if (typeof args.token !== 'string' || args.token.trim() === '') {
    return { status: 'absent' };
  }
  const verified = verifyWebsiteEmbedBooking(args);
  if (!verified.ok) return { status: 'invalid' };
  return { status: 'valid', mode: verified.mode };
}

export function issueWebsiteEmbedBookingToken(args: {
  businessSlug: string;
  embed: string | string[] | null | undefined;
  mode: string | string[] | null | undefined;
  secret?: string;
}): string | null {
  if (!isBookingEmbedParam(args.embed)) return null;
  return signWebsiteEmbedBooking({
    businessSlug: args.businessSlug,
    mode: parseWebsiteEmbedInstallMode(args.mode),
    secret: args.secret,
  });
}
