/** Marks the booking flow when it is open inside the website modal. */
export const BOOKING_EMBED_QUERY = 'embed';
export const BOOKING_EMBED_VALUE = '1';

/** Which website install opened this booking. Link mode does not open the flow. */
export const BOOKING_EMBED_MODE_QUERY = 'mode';

export const WEBSITE_EMBED_INSTALL_MODES = [
  'inline',
  'popup',
  'floating',
] as const;

export type WebsiteEmbedInstallMode =
  (typeof WEBSITE_EMBED_INSTALL_MODES)[number];

export function isBookingEmbedParam(
  value: string | string[] | null | undefined
): boolean {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === BOOKING_EMBED_VALUE;
}

export function parseWebsiteEmbedInstallMode(
  value: string | string[] | null | undefined
): WebsiteEmbedInstallMode | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const mode = raw?.trim().toLowerCase();
  return WEBSITE_EMBED_INSTALL_MODES.find(item => item === mode) ?? null;
}

/** Keep `embed=1` on booking URLs opened from the website modal. */
export function withBookingEmbedPath(
  path: string,
  embed: boolean,
  mode?: WebsiteEmbedInstallMode | null
): string {
  if (!embed) return path;
  const hashIndex = path.indexOf('#');
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const queryIndex = withoutHash.indexOf('?');
  const pathname =
    queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const params = new URLSearchParams(
    queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : ''
  );
  params.set(BOOKING_EMBED_QUERY, BOOKING_EMBED_VALUE);
  if (mode) params.set(BOOKING_EMBED_MODE_QUERY, mode);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}
