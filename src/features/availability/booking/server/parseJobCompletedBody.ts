/**
 * Parse and validate the `job_completed` request body.
 * Accepts `{ action: "job_completed" }` only (mobile today) or the full payload.
 */

import {
  JOB_COMPLETED_ACTION,
  SESSION_PAYMENT_METHODS,
  type JobCompletedRequestBody,
  type JobCompletedSessionPaymentInput,
  type SessionPaymentMethod,
} from './jobCompletedTypes';
import { parseSessionFeesInput } from './parseSessionFeesInput';

/** Phone-facing sentences. Each is under 160 characters and has no ids. */
export const JOB_COMPLETED_CLIENT_ERROR = {
  tipNotPositive: 'Enter a tip greater than $0.',
  tipNeedsPayment: 'Add a payment before adding a tip.',
  tipLargerThanCollected: 'The tip is larger than the amount collected.',
  amountCollected: 'Enter the amount collected.',
  method: 'Choose cash, payment app, other, or Tap to Pay.',
  tooLarge: 'That amount is too large.',
  offlineCardCharge: 'This payment should not include a card charge.',
  cardChargeMismatch: 'The card charge does not match the amount collected.',
  stillDue: 'Payment is still due on this booking.',
} as const;

/** $1,000,000.00. Equal to this is allowed. Above it is rejected. */
const MAX_COLLECTED_CENTS = 100_000_000;

const OFFLINE_METHODS = new Set<SessionPaymentMethod>([
  'cash',
  'payment_app',
  'other',
]);

export type ParseJobCompletedBodyResult =
  | { ok: true; body: JobCompletedRequestBody }
  | { ok: false; error: string };

function parseSessionFees(raw: unknown) {
  return parseSessionFeesInput(raw);
}

function isWholeCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isSessionMethod(value: unknown): value is SessionPaymentMethod {
  return (
    typeof value === 'string' &&
    (SESSION_PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

/** Blank and null are not a card charge. A non-string value is invalid. */
function readStripeCharge(
  raw: unknown
): { kind: 'none' } | { kind: 'id'; id: string } | { kind: 'invalid' } {
  if (raw === undefined || raw === null) return { kind: 'none' };
  if (typeof raw !== 'string') return { kind: 'invalid' };
  const id = raw.trim();
  if (!id) return { kind: 'none' };
  return { kind: 'id', id };
}

function parseSessionPayment(
  raw: unknown
):
  | { ok: true; payment?: JobCompletedSessionPaymentInput }
  | { ok: false; error: string } {
  if (raw === undefined) return { ok: true };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.method };
  }

  const record = raw as {
    method?: unknown;
    amountCents?: unknown;
    stripePaymentIntentId?: unknown;
  };
  if (!isSessionMethod(record.method)) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.method };
  }
  if (!isWholeCents(record.amountCents) || record.amountCents < 0) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.amountCollected };
  }
  if (record.amountCents > MAX_COLLECTED_CENTS) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tooLarge };
  }

  const charge = readStripeCharge(record.stripePaymentIntentId);
  if (OFFLINE_METHODS.has(record.method) && charge.kind !== 'none') {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.offlineCardCharge };
  }
  if (record.method === 'tap_to_pay' && charge.kind === 'invalid') {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.cardChargeMismatch };
  }

  return {
    ok: true,
    payment: {
      method: record.method,
      amountCents: record.amountCents,
      ...(charge.kind === 'id' ? { stripePaymentIntentId: charge.id } : {}),
    },
  };
}

/**
 * Omitted and 0 mean no tip. Any other present value must be an integer above 0.
 */
function parseJobCompletedTip(
  raw: unknown
): { ok: true; tipCents: number } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || !('tipCents' in raw)) {
    return { ok: true, tipCents: 0 };
  }
  const tipField = (raw as { tipCents?: unknown }).tipCents;
  if (tipField === undefined || tipField === 0) {
    return { ok: true, tipCents: 0 };
  }
  if (!isWholeCents(tipField) || tipField <= 0) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tipNotPositive };
  }
  if (tipField > MAX_COLLECTED_CENTS) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tooLarge };
  }
  return { ok: true, tipCents: tipField };
}

export function parseJobCompletedBody(
  raw: unknown
): ParseJobCompletedBodyResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const action = (raw as { action?: unknown }).action;
  if (action !== JOB_COMPLETED_ACTION) {
    return { ok: false, error: 'Invalid action.' };
  }

  const sessionFees = parseSessionFees(
    (raw as { sessionFees?: unknown }).sessionFees
  );
  if (sessionFees === null) {
    return {
      ok: false,
      error: 'sessionFees must be an array of { label, amountCents }.',
    };
  }

  const tip = parseJobCompletedTip(raw);
  if (!tip.ok) return tip;

  const sessionPaymentField = (raw as { sessionPayment?: unknown })
    .sessionPayment;
  if (tip.tipCents > 0 && sessionPaymentField === undefined) {
    return { ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tipNeedsPayment };
  }

  const sessionPayment = parseSessionPayment(sessionPaymentField);
  if (!sessionPayment.ok) return sessionPayment;

  if (
    sessionPayment.payment &&
    tip.tipCents > sessionPayment.payment.amountCents
  ) {
    return {
      ok: false,
      error: JOB_COMPLETED_CLIENT_ERROR.tipLargerThanCollected,
    };
  }

  return {
    ok: true,
    body: {
      action: JOB_COMPLETED_ACTION,
      sessionFees,
      ...(sessionPayment.payment
        ? { sessionPayment: sessionPayment.payment }
        : {}),
      ...(tip.tipCents > 0 ? { tipCents: tip.tipCents } : {}),
    },
  };
}
