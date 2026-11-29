/** Session fee and discount lines cannot exceed this. Matches the close-out parser. */
export const WEB_COMPLETE_LINE_MAX_CENTS = 999_999;

/** Door amount, tip included. One cent over this is rejected. */
export const WEB_COMPLETE_COLLECTED_MAX_CENTS = 100_000_000;

/** Fee and discount names. Matches the close-out parser. */
export const WEB_COMPLETE_LABEL_MAX_LENGTH = 120;

export interface WebCompleteSessionLine {
  kind: 'fee' | 'discount';
  label: string;
  amountCents: number;
}

export interface WebCompleteCollection {
  balanceCents: number;
  feeCents: number;
  discountCents: number;
  tipCents: number;
  /** Balance after the fee and discount. The tip is not included. */
  jobDueCents: number;
  /** What the owner collects, tip included. */
  collectCents: number;
  error: string | null;
}

export type WebCompleteDraft =
  | { error: string }
  | { kind: 'tip'; amountCents: number }
  | WebCompleteSessionLine;

export function completeMoneyInputToCents(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned || cleaned === '.') return 0;
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return 0;
  const dollars = Number(match[1]);
  const cents = Number(`${match[2] ?? ''}00`.slice(0, 2));
  if (!Number.isSafeInteger(dollars) || !Number.isSafeInteger(cents)) return 0;
  const total = dollars * 100 + cents;
  return Number.isSafeInteger(total)
    ? total
    : WEB_COMPLETE_COLLECTED_MAX_CENTS + 1;
}

/**
 * Web complete sheet math. Each fee raises the amount due. Each discount
 * lowers it. The tip is collected on top and is not part of the job price.
 */
export function resolveWebCompleteCollection(input: {
  balanceCents: number;
  lines: readonly WebCompleteSessionLine[];
  tipCents: number;
}): WebCompleteCollection {
  const balanceCents = Math.max(0, Math.round(input.balanceCents) || 0);
  const tipCents = Math.max(0, Math.round(input.tipCents) || 0);
  let feeCents = 0;
  let discountCents = 0;
  let lineTooLarge = false;

  for (const line of input.lines) {
    const amountCents = Math.max(0, Math.round(line.amountCents) || 0);
    if (amountCents > WEB_COMPLETE_LINE_MAX_CENTS) lineTooLarge = true;
    if (line.kind === 'discount') discountCents += amountCents;
    else feeCents += amountCents;
  }

  const jobDueCents = Math.max(0, balanceCents + feeCents - discountCents);
  const collectCents = jobDueCents + tipCents;

  let error: string | null = null;
  if (
    lineTooLarge ||
    tipCents > WEB_COMPLETE_COLLECTED_MAX_CENTS ||
    collectCents > WEB_COMPLETE_COLLECTED_MAX_CENTS
  ) {
    error = 'That amount is too large.';
  } else if (discountCents > balanceCents + feeCents) {
    error = "Discount can't be more than the balance.";
  }

  return {
    balanceCents,
    feeCents,
    discountCents,
    tipCents,
    jobDueCents,
    collectCents,
    error,
  };
}

/** Check a fee, discount, or tip before it is added to the sheet. */
export function draftWebCompleteLine(input: {
  kind: 'fee' | 'discount' | 'tip';
  label: string;
  amountRaw: string;
  balanceCents: number;
  lines: readonly WebCompleteSessionLine[];
}): WebCompleteDraft {
  const amountCents = completeMoneyInputToCents(input.amountRaw);
  const maxCents =
    input.kind === 'tip'
      ? WEB_COMPLETE_COLLECTED_MAX_CENTS
      : WEB_COMPLETE_LINE_MAX_CENTS;
  if (amountCents <= 0) return { error: 'Enter an amount.' };
  if (amountCents > maxCents) return { error: 'That amount is too large.' };

  if (input.kind === 'tip') return { kind: 'tip', amountCents };

  const label = input.label.trim();
  if (!label) return { error: 'Enter a name.' };
  if (label.length > WEB_COMPLETE_LABEL_MAX_LENGTH) {
    return { error: 'That name is too long.' };
  }

  if (input.kind === 'discount') {
    const current = resolveWebCompleteCollection({
      balanceCents: input.balanceCents,
      lines: input.lines,
      tipCents: 0,
    });
    if (
      current.discountCents + amountCents >
      current.balanceCents + current.feeCents
    ) {
      return { error: "Discount can't be more than the balance." };
    }
  }

  return { kind: input.kind, label, amountCents };
}
