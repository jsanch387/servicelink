/**
 * Cadence unit for a subscription option.
 * Maps cleanly to Stripe Price `recurring.interval` (+ `interval_count`).
 */
export type SubscriptionCadenceUnit = 'week' | 'month' | 'year';

/**
 * One billing cadence an owner offers on a plan
 * (e.g. weekly, every 2 weeks, monthly).
 */
export interface SubscriptionCadenceOption {
  id: string;
  /** Stripe-style interval unit. */
  intervalUnit: SubscriptionCadenceUnit;
  /** Stripe-style interval count (1 = weekly, 2 = every 2 weeks). */
  intervalCount: number;
  /** Plan price each billing period, in cents, before tax. */
  priceCents: number;
  /** Tax added on top when the shop rate is on. Omitted when there is no tax. */
  taxCents?: number;
  taxRateBps?: number;
  /** Pre-select this option when the card loads. */
  isDefault?: boolean;
  /** Set when this price belongs to a named option such as Truck. */
  optionId?: string;
  optionName?: string;
  /** Visit length for that named option. */
  visitDurationMinutes?: number;
}

/**
 * Customer-facing subscription plan (owner-created).
 * Pure UI shape for now — backend/API will own persistence later.
 */
export interface CustomerSubscriptionPlan {
  id: string;
  name: string;
  description: string;
  /** How long each visit lasts (minutes) — used for public slotting. */
  visitDurationMinutes?: number;
  /** Cadences the customer can choose from (at least one). */
  cadenceOptions: SubscriptionCadenceOption[];
  /** Optional highlight for the recommended / most popular plan. */
  isPopular?: boolean;
}

/** @deprecated Prefer SubscriptionCadenceUnit + intervalCount. */
export type SubscriptionBillingInterval = 'week' | 'month' | 'quarter' | 'year';
