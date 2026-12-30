/**
 * Types for the "new availability booking" email to the business owner (V2).
 */

export interface AddOnForEmail {
  id: string;
  name: string;
  priceCents: number;
}

/** Optional payment summary for customer + owner emails (same HTML template). */
export interface AvailabilityBookingPaymentSummary {
  /** Section heading in the email card (default: "Payment"). */
  title?: string;
  /** Label/value rows shown in the payment card. */
  rows: Array<{ label: string; value: string }>;
  /**
   * Full-width heading + optional detail (membership visits). When set, the
   * template uses this instead of two-column rows so copy isn’t squeezed on
   * phones.
   */
  statement?: { heading: string; detail?: string };
  /** Small note under the table (non–card flows, or extra copy). */
  note?: string;
  /**
   * Card was charged through Stripe (booking checkout). Template shows a
   * Stripe receipt disclaimer with different wording for customer vs owner.
   */
  stripeCardPayment?: boolean;
}

export interface AvailabilityBookingNotificationPayload {
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerVehicleYear?: string;
  customerVehicleMake?: string;
  customerVehicleModel?: string;
  customerPetName?: string;
  customerPetSpecies?: string;
  customerPetBreed?: string;
  customerPetSize?: string;
  serviceName: string;
  /** Multi-price option selected by customer (e.g., Sedan, SUV). */
  servicePriceOptionLabel?: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  servicePriceCents?: number;
  /** Add-ons selected at booking. */
  selectedAddOns?: AddOnForEmail[];
  /** Total price (base + add-ons), pre-discount. */
  totalPriceCents?: number;
  /**
   * When a sale (or later promo) applies at book time — shown in Service details.
   * `totalPriceCents` stays pre-discount; email shows estimated total after discount.
   */
  discount?: {
    label: string;
    discountCents: number;
    estimatedTotalCents: number;
  };
  /** Sales tax on the price after discounts. The email total includes this. */
  salesTax?: {
    label: string;
    taxCents: number;
  } | null;
  /**
   * Multi-job visit: one entry per job. When present (length ≥ 1), the template
   * lists each job instead of the single top-level service section.
   */
  jobs?: AvailabilityBookingEmailJob[];
  /** Shown in both customer confirmation and owner notification when set. */
  paymentSummary?: AvailabilityBookingPaymentSummary;
  /** Where service happens (mobile at customer vs shop visit). */
  serviceLocation?: AvailabilityBookingServiceLocationEmail;
  /** Customer or job notes from the booking form (omitted in email when empty). */
  customerNotes?: string;
  /** Owner scheduled this appointment from the dashboard (not a public self-booking). */
  createdByOwner?: boolean;
  /** Public customer asked for a time the business still has to approve. */
  appointmentRequest?: boolean;
  /** Customer appointment hub URL. Shown only on the customer confirmation email. */
  hubUrl?: string | null;
  /** Owner created this visit and a deposit is required to hold the time. */
  depositRequired?: boolean;
  depositAmountCents?: number;
}

/** One job line in a multi-job visit confirmation email. */
export interface AvailabilityBookingEmailJob {
  serviceName: string;
  servicePriceOptionLabel?: string;
  servicePriceCents?: number;
  selectedAddOns?: AddOnForEmail[];
  durationMinutes: number;
  customerVehicleYear?: string;
  customerVehicleMake?: string;
  customerVehicleModel?: string;
  customerPetName?: string;
  customerPetSpecies?: string;
  customerPetBreed?: string;
  customerPetSize?: string;
  /** Gross job total (service + add-ons), pre-discount. */
  totalPriceCents?: number;
  discount?: {
    label: string;
    discountCents: number;
    estimatedTotalCents: number;
  };
}

export interface AvailabilityBookingServiceLocationEmail {
  type: 'mobile' | 'shop';
  formattedAddress: string;
}

export interface SendAvailabilityBookingNotificationResult {
  sent: boolean;
  error?: string;
}
