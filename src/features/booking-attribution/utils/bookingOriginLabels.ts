import type { BookingReferralSource, BookingSource } from '../constants';
import { isBookingSource, WEBSITE_BOOKING_REFERRAL_SOURCE } from '../constants';
import type { WebsiteEmbedInstallMode } from '@/features/website-embed/bookingEmbedQuery';
import { parseBookingReferralSource } from './bookingReferralCookieValue';

export const BOOKING_SOURCE_LABELS: Record<BookingSource, string> = {
  owner: 'Owner created',
  public: 'Booking link',
  quote: 'Quote',
  subscription: 'Subscription',
};

export const BOOKING_REFERRAL_SOURCE_LABELS: Record<
  BookingReferralSource,
  string
> = {
  marketplace: 'Find detailers',
};

export const WEBSITE_EMBED_MODE_LABELS: Record<
  WebsiteEmbedInstallMode,
  string
> = {
  inline: 'Inline',
  popup: 'Pop-up',
  floating: 'Floating button',
};

export function bookingSourceLabel(
  source: string | null | undefined
): string | null {
  return isBookingSource(source) ? BOOKING_SOURCE_LABELS[source] : null;
}

export function bookingReferralSourceLabel(
  referral: string | null | undefined
): string | null {
  const parsed = parseBookingReferralSource(referral);
  return parsed ? BOOKING_REFERRAL_SOURCE_LABELS[parsed] : null;
}

/** e.g. "Quote · Find detailers", "Booking link", or "Your website · Pop-up". */
export function formatBookingOriginLabel(
  source: string | null | undefined,
  referral: string | null | undefined,
  websiteEmbedMode?: string | null
): string | null {
  if (referral === WEBSITE_BOOKING_REFERRAL_SOURCE) {
    const mode =
      websiteEmbedMode === 'inline' ||
      websiteEmbedMode === 'popup' ||
      websiteEmbedMode === 'floating'
        ? WEBSITE_EMBED_MODE_LABELS[websiteEmbedMode]
        : null;
    return mode ? `Your website · ${mode}` : 'Your website';
  }
  const origin = bookingSourceLabel(source);
  if (!origin) return null;
  const channel = bookingReferralSourceLabel(referral);
  return channel ? `${origin} · ${channel}` : origin;
}
