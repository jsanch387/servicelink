import crypto from 'crypto';

/**
 * URL-safe alphabet without ambiguous glyphs (0/O, 1/I/l).
 * 12 chars from 56 symbols is about 70 bits, enough for a capability URL.
 */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ALPHABET_LEN = ALPHABET.length;
const REJECT_AT = Math.floor(256 / ALPHABET_LEN) * ALPHABET_LEN;

export const APPOINTMENT_HUB_CODE_LENGTH = 12;

export function generateAppointmentHubCode(
  length: number = APPOINTMENT_HUB_CODE_LENGTH
): string {
  let out = '';
  while (out.length < length) {
    const bytes = crypto.randomBytes(length);
    for (const byte of bytes) {
      if (byte >= REJECT_AT) continue;
      out += ALPHABET[byte % ALPHABET_LEN]!;
      if (out.length === length) break;
    }
  }
  return out;
}

export function isAppointmentHubCode(raw: string): boolean {
  const code = raw.trim();
  if (code.length !== APPOINTMENT_HUB_CODE_LENGTH) return false;
  for (const ch of code) {
    if (!ALPHABET.includes(ch)) return false;
  }
  return true;
}

export function isAppointmentHubPreviewCode(value: string): boolean {
  return value.trim().toLowerCase() === 'preview';
}
