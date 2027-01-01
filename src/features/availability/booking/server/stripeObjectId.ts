/** Stripe ids arrive as a string or an expanded object. */
export function stripeObjectId(
  value: string | { id?: string | null } | null | undefined
): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value.id === 'string') return value.id.trim();
  return '';
}
