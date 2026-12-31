/**
 * Types for Availability Booking dashboard (V2) – owner view.
 * UI / mock only. Kept separate from request booking.
 */

import type { BookingSource } from '@/features/booking-attribution/constants';

export type AvailabilityBookingStatus =
  | 'requested'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface AvailabilityBookingAddress {
  street: string;
  unitApt?: string;
  city: string;
  state: string;
  zip: string;
}

export interface AddOnAtBookingDisplay {
  id: string;
  name: string;
  priceCents: number;
}

/** One job line on a multi-job (or single job_details) appointment. */
export interface AvailabilityBookingJobDisplay {
  serviceName: string;
  servicePriceOptionLabel: string | null;
  servicePriceCents: number;
  durationMinutes: number;
  selectedAddOns: AddOnAtBookingDisplay[];
  /** Preformatted "YYYY Make Model", or null when unset. */
  vehicleLabel: string | null;
}

export interface BookingCloseoutLineDisplay {
  kind: 'fee' | 'discount';
  label: string;
  amountCents: number;
}

/** Fees, discounts, and tip recorded when the visit was completed. */
export interface BookingCloseoutDisplay {
  lines: BookingCloseoutLineDisplay[];
  tipCents: number;
}

export interface BookingPaymentSummaryDisplay {
  paymentStatus: string;
  /** `pay_now` | `pay_in_person` | `none` | `membership` (plan-covered visit). */
  paymentMethodSelected: string;
  currency: string;
  totalAmountCents: number;
  paidOnlineAmountCents: number;
  remainingAmountCents: number;
  /** Online deposit requested for this visit. Zero or omitted means none. */
  requiredOnlineAmountCents?: number;
  /**
   * Door payment, tip included. Zero or omitted means nothing was collected
   * at the visit.
   */
  collectedAtVisitCents?: number;
  /** Frozen tax on this job. Zero or omitted means the price had no tax. */
  taxCents?: number;
  taxRateBps?: number;
  /** Owner cancel outcome for a collected online payment. */
  depositResolution?: 'refunded' | 'kept' | null;
  refundedAmountCents?: number;
  refundStatus?: 'pending' | 'succeeded' | 'failed' | null;
}

export interface AvailabilityBookingDisplay {
  id: string;
  /** Server-derived origin of this booking; null for legacy/system rows. */
  bookingSource?: BookingSource | null;
  /** Channel label, including the website install when this came from the shop site. */
  bookingOriginLabel?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerVehicleYear?: string;
  customerVehicleMake?: string;
  customerVehicleModel?: string;
  serviceName: string;
  serviceDurationMinutes: number;
  servicePriceCents: number | null;
  /** Add-ons selected at booking time. */
  addonDetails: AddOnAtBookingDisplay[];
  /**
   * Per-job line items from `job_details` when present.
   * Empty for legacy single-job rows that never wrote job_details.
   */
  jobs: AvailabilityBookingJobDisplay[];
  /** Discount snapshot from booking create (sale/promo), if any. */
  discount?: {
    source: 'sale' | 'promo';
    label: string;
    discountCents: number;
    subtotalCents: number;
  } | null;
  date: string;
  time: string;
  /** Local wall start `HH:mm` (00/30) for slot generation and reschedule APIs. */
  startTimeHHmm: string;
  status: AvailabilityBookingStatus;
  /** Owner practice appointment from onboarding. */
  isTest?: boolean;
  address: AvailabilityBookingAddress;
  notes: string;
  createdAt: string;
  /** True when this customer already left a review for the business (from list API). */
  customerAlreadyReviewed?: boolean;
  /** True when completing will send a review invite email (from list API). */
  willSendReviewInviteOnComplete?: boolean;
  /** Present when booking has payment summary data. */
  payment?: BookingPaymentSummaryDisplay | null;
  /** Fees, discounts, and tip from close-out. Absent when none were added. */
  closeout?: BookingCloseoutDisplay | null;
  /** Shop worker on this job. Null / omitted = unassigned. */
  assignedUserId?: string | null;
}
