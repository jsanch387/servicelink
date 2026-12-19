'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import {
  BOOKING_EMBED_MODE_QUERY,
  BOOKING_EMBED_QUERY,
  isBookingEmbedParam,
  parseWebsiteEmbedInstallMode,
  withBookingEmbedPath,
} from './bookingEmbedQuery';

/** Keep website-modal booking links on the same embedded flow. */
export function useBookingEmbedPath() {
  const params = useSearchParams();
  const embed = isBookingEmbedParam(params.get(BOOKING_EMBED_QUERY));
  const mode = parseWebsiteEmbedInstallMode(
    params.get(BOOKING_EMBED_MODE_QUERY)
  );
  return useCallback(
    (path: string) => withBookingEmbedPath(path, embed, mode),
    [embed, mode]
  );
}

export function useBookingEmbed() {
  return isBookingEmbedParam(useSearchParams().get(BOOKING_EMBED_QUERY));
}
