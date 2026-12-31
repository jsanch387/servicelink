/**
 * Availability feature – V2 (availability) bookings: create and list.
 * Used by API routes only. Do not import from client components.
 */

import {
  ownerBookingSlotValidationMessage,
  validateOwnerBookingSlot,
} from '@/features/availability/booking/server/validateOwnerBookingSlot';
import type {
  BookingSource,
  StoredBookingReferral,
} from '@/features/booking-attribution/constants';
import { upsertCustomerForBooking } from '@/features/customer-management/server/upsertCustomerForBooking';
import {
  upsertCustomerPetsFromBooking,
  upsertCustomerVehiclesFromBooking,
} from '@/features/customer-management/server/upsertCustomerAssets';
import { buildPetAssetDraft } from '@/features/customer-management/utils/customerAssetTypes';
import { hydrateBookingRowsForDisplay } from '@/features/availability/booking/server/hydrateBookingRowsForDisplay';
import { wallClockHHmm } from '@/features/availability/booking/utils/wallClockHHmm';
import type { BookingDiscountSnapshot } from '@/features/marketing/server/resolveBookingSaleDiscountSnapshot';
import { bookingDiscountColumnsFromSnapshot } from '@/features/marketing/server/resolveBookingSaleDiscountSnapshot';
import { resolveDiscountColumnsForReschedule } from '@/features/marketing/server/resolveDiscountColumnsForReschedule';
import { ensureAppointmentHubLink } from '@/features/appointment-hub/server/ensureAppointmentHubLink';
import { ownerHasProAccessForBusiness } from '@/features/pricing/server/ownerHasProAccessForBusiness';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingRow } from '../booking/dashboard/utils/mapBookingRowToDisplay';
import type { AddOnAtBooking, CustomerFormData } from '../booking/types';
import type { BookingJobDetailsItem } from '../booking/utils/ownerManualBookingJobs';

const TABLE = 'bookings';

export type { BookingSource } from '@/features/booking-attribution/constants';

/** How the customer committed to pay when no Stripe checkout row is involved. */
export type PublicBookingNoCheckoutPaymentMethod =
  | 'pay_now'
  | 'pay_in_person'
  | 'none'
  /** Membership / subscription visit — covered by plan, not collect-in-person. */
  | 'membership';

export interface CreateBookingPayload {
  business_id: string;
  business_slug: string | null;
  booking_source: BookingSource | null;
  referral_source: StoredBookingReferral | null;
  website_embed_mode: 'inline' | 'popup' | 'floating' | null;
  service_id: string | null;
  service_name: string;
  service_price_cents: number | null;
  addon_details: AddOnAtBooking[] | null;
  duration_minutes: number;
  scheduled_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm (Postgres time accepts this)
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  customer_street_address: string | null;
  customer_unit_apt: string | null;
  customer_city: string | null;
  customer_state: string | null;
  customer_zip: string | null;
  customer_vehicle_year: string | null;
  customer_vehicle_make: string | null;
  customer_vehicle_model: string | null;
  customer_notes: string | null;
  customer_id: string;
  service_location_type: 'mobile' | 'shop' | null;
  /** Appointment id; equals booking id after insert for new appointments. */
  visit_id: string;
  /** Always 0 in the appointment-centric model. */
  visit_job_index: number;
  /** Number of jobs in this appointment (>= 1). */
  visit_job_count: number;
  /** Jobs line items; null for legacy single-job rows using top-level columns only. */
  job_details: BookingJobDetailsItem[] | null;
  discount_source: 'sale' | 'promo' | null;
  discount_sale_id: string | null;
  discount_promo_code_id: string | null;
  discount_type: string | null;
  discount_value: number | null;
  subtotal_cents: number | null;
  discount_cents: number | null;
  discount_label: string | null;
  /** Shop user who created the appointment. Null for customer and system creates. */
  created_by_user_id: string | null;
}

function mapCustomerToRow(
  c: CustomerFormData
): Omit<
  CreateBookingPayload,
  | 'business_id'
  | 'business_slug'
  | 'booking_source'
  | 'referral_source'
  | 'website_embed_mode'
  | 'service_id'
  | 'service_name'
  | 'service_price_cents'
  | 'addon_details'
  | 'duration_minutes'
  | 'scheduled_date'
  | 'start_time'
  | 'customer_id'
  | 'service_location_type'
  | 'visit_id'
  | 'visit_job_index'
  | 'visit_job_count'
  | 'job_details'
  | 'discount_source'
  | 'discount_sale_id'
  | 'discount_promo_code_id'
  | 'discount_type'
  | 'discount_value'
  | 'subtotal_cents'
  | 'discount_cents'
  | 'discount_label'
  | 'created_by_user_id'
> {
  return {
    customer_name: c.fullName.trim(),
    customer_email: c.email.trim() ? c.email.trim() : null,
    customer_phone: c.phone?.trim() || null,
    customer_street_address: c.streetAddress?.trim() || null,
    customer_unit_apt: c.unitApt?.trim() || null,
    customer_city: c.city?.trim() || null,
    customer_state: c.state?.trim() || null,
    customer_zip: c.zip?.trim() || null,
    customer_vehicle_year: c.vehicleYear?.trim() || null,
    customer_vehicle_make: c.vehicleMake?.trim() || null,
    customer_vehicle_model: c.vehicleModel?.trim() || null,
    customer_notes: c.notes?.trim() || null,
  };
}

/**
 * Inserts one booking row (one appointment). Uses admin/service client so RLS
 * does not block insert. Caller must validate slot and resolve business by slug.
 *
 * Always sets visit columns. When `visitId` is omitted, `visit_id` is set equal
 * to the new booking id after insert (appointment id === booking id).
 */
export async function createBooking(
  supabase: SupabaseClient<Database>,
  payload: {
    businessId: string;
    businessSlug: string;
    /** Server-derived origin. Required on every new appointment. */
    bookingSource: BookingSource;
    /** Channel that sent the customer here; null for direct visits. */
    referralSource?: StoredBookingReferral | null;
    /** Website install. Set only with referralSource `website`. */
    websiteEmbedMode?: 'inline' | 'popup' | 'floating' | null;
    serviceId?: string | null;
    serviceName: string;
    servicePriceCents?: number;
    selectedAddOns?: AddOnAtBooking[];
    durationMinutes: number;
    scheduledDate: string;
    startTime: string;
    customer: CustomerFormData;
    serviceLocationType?: 'mobile' | 'shop' | null;
    /** Server-resolved sale/promo snapshot; null clears discount columns. */
    discountSnapshot?: BookingDiscountSnapshot | null;
    /** Optional jobs line items (owner multi-job appointment). */
    jobDetails?: BookingJobDetailsItem[] | null;
    /** Job count denormalized on the row; defaults from jobDetails length or 1. */
    visitJobCount?: number;
    /**
     * When set, written to `customers.sms_opt_in` (public booking / membership).
     * Omit for owner manual so we do not overwrite an existing preference.
     */
    smsOptIn?: boolean;
    /** Signed-in owner or teammate. Omit for customer and system creates. */
    createdByUserId?: string | null;
    /** Owner test appointment from onboarding. Does not count as a real booking. */
    isTest?: boolean;
    /**
     * Public appointment request. Omit to keep the column default (`confirmed`).
     */
    status?: 'requested';
  }
): Promise<{ id: string; customerId: string; visitId: string }> {
  const addonDetails =
    payload.selectedAddOns?.length && payload.selectedAddOns.length > 0
      ? payload.selectedAddOns
      : null;

  const { id: customerId } = await upsertCustomerForBooking(
    supabase,
    payload.businessId,
    {
      fullName: payload.customer.fullName,
      email: payload.customer.email,
      phone: payload.customer.phone,
      ...(typeof payload.smsOptIn === 'boolean'
        ? { smsOptIn: payload.smsOptIn }
        : {}),
    }
  );

  const discountColumns = bookingDiscountColumnsFromSnapshot(
    payload.discountSnapshot
  );

  const customerPetDraft = buildPetAssetDraft({
    name: payload.customer.petName ?? '',
    species: payload.customer.petSpecies ?? '',
    breed: payload.customer.petBreed ?? '',
    size: payload.customer.petSize ?? '',
  });
  const incomingJobDetails =
    payload.jobDetails && payload.jobDetails.length > 0
      ? payload.jobDetails
      : null;
  const jobDetails =
    incomingJobDetails ??
    (customerPetDraft
      ? [
          {
            serviceId: payload.serviceId ?? null,
            serviceName: payload.serviceName.trim(),
            servicePriceOptionLabel: null,
            servicePriceCents: payload.servicePriceCents ?? 0,
            selectedAddOns: payload.selectedAddOns ?? [],
            durationMinutes: payload.durationMinutes,
            vehicle: null,
            pet: customerPetDraft.attributes,
          },
        ]
      : null);
  const visitJobCount =
    payload.visitJobCount ??
    (jobDetails?.length && jobDetails.length > 0 ? jobDetails.length : 1);
  const provisionalVisitId = crypto.randomUUID();

  const row: CreateBookingPayload = {
    business_id: payload.businessId,
    business_slug: payload.businessSlug || null,
    booking_source: payload.bookingSource,
    referral_source: payload.referralSource ?? null,
    website_embed_mode:
      payload.referralSource === 'website'
        ? (payload.websiteEmbedMode ?? null)
        : null,
    service_id: payload.serviceId ?? null,
    service_name: payload.serviceName.trim(),
    service_price_cents: payload.servicePriceCents ?? null,
    addon_details: addonDetails,
    duration_minutes: payload.durationMinutes,
    scheduled_date: payload.scheduledDate,
    start_time: payload.startTime,
    ...mapCustomerToRow(payload.customer),
    customer_id: customerId,
    service_location_type: payload.serviceLocationType ?? null,
    visit_id: provisionalVisitId,
    visit_job_index: 0,
    visit_job_count: visitJobCount,
    job_details: jobDetails,
    ...discountColumns,
    created_by_user_id: payload.createdByUserId?.trim() || null,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .insert({
      ...row,
      is_test: payload.isTest === true,
      ...(payload.status === 'requested' ? { status: 'requested' } : {}),
    })
    .select('id, customer_id')
    .single();

  if (error) {
    throw error;
  }

  if (!data?.customer_id) {
    throw new Error(
      'Booking was created without customer_id. Add a nullable `customer_id` uuid column on `bookings` referencing `customers(id)` (or fix RLS) so each booking links to a customer row.'
    );
  }

  const bookingId = data.id as string;

  // Appointment id = booking id.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: visitErr } = await (supabase as any)
    .from(TABLE)
    .update({ visit_id: bookingId })
    .eq('id', bookingId);
  if (visitErr) {
    throw visitErr;
  }

  await ensureAppointmentHubLink(supabase, {
    visitId: bookingId,
    businessId: payload.businessId,
  });

  // Persist reusable customer assets (vehicles now; pets/boats later).
  // Failures here must not roll back the booking — CRM enrichment only.
  try {
    await upsertCustomerVehiclesFromBooking(supabase, {
      businessId: payload.businessId,
      customerId: data.customer_id as string,
      customerVehicle: {
        year: payload.customer.vehicleYear,
        make: payload.customer.vehicleMake,
        model: payload.customer.vehicleModel,
      },
      jobVehicles: (jobDetails ?? []).map(job => job.vehicle ?? null),
    });
    await upsertCustomerPetsFromBooking(supabase, {
      businessId: payload.businessId,
      customerId: data.customer_id as string,
      customerPet: {
        name: payload.customer.petName,
        species: payload.customer.petSpecies,
        breed: payload.customer.petBreed,
        size: payload.customer.petSize,
      },
      jobPets: (jobDetails ?? []).map(job => job.pet ?? null),
    });
  } catch (assetErr) {
    console.error('[createBooking] customer asset upsert failed', {
      bookingId,
      customerId: data.customer_id,
      error: assetErr,
    });
  }

  return {
    id: bookingId,
    customerId: data.customer_id as string,
    visitId: bookingId,
  };
}

/** Address / vehicle snapshot from the customer's most recent booking, if any. */
async function loadLatestBookingCustomerSnapshotForCustomer(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  businessId: string,
  customerId: string
): Promise<Partial<
  Pick<
    CustomerFormData,
    | 'streetAddress'
    | 'unitApt'
    | 'city'
    | 'state'
    | 'zip'
    | 'vehicleYear'
    | 'vehicleMake'
    | 'vehicleModel'
  >
> | null> {
  const { data, error } = await db
    .from('bookings')
    .select(
      'customer_street_address, customer_unit_apt, customer_city, customer_state, customer_zip, customer_vehicle_year, customer_vehicle_make, customer_vehicle_model'
    )
    .eq('business_id', businessId)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const row = data as {
    customer_street_address?: string | null;
    customer_unit_apt?: string | null;
    customer_city?: string | null;
    customer_state?: string | null;
    customer_zip?: string | null;
    customer_vehicle_year?: string | null;
    customer_vehicle_make?: string | null;
    customer_vehicle_model?: string | null;
  };

  const street = String(row.customer_street_address ?? '').trim();
  const city = String(row.customer_city ?? '').trim();
  if (!street && !city) {
    return null;
  }

  return {
    streetAddress: street,
    unitApt: String(row.customer_unit_apt ?? '').trim(),
    city,
    state: String(row.customer_state ?? '').trim(),
    zip: String(row.customer_zip ?? '').trim(),
    vehicleYear: String(row.customer_vehicle_year ?? '').trim(),
    vehicleMake: String(row.customer_vehicle_make ?? '').trim(),
    vehicleModel: String(row.customer_vehicle_model ?? '').trim(),
  };
}

/**
 * Inserts a booking for an existing `customers` row (no upsert). Denormalized
 * customer fields are copied from the customer record; address/vehicle are
 * filled from their latest booking when present. Server-only.
 */
export async function createBookingForExistingCustomer(
  supabase: SupabaseClient<Database>,
  payload: {
    businessId: string;
    businessSlug: string;
    customerId: string;
    serviceId?: string | null;
    serviceName: string;
    servicePriceCents?: number | null;
    selectedAddOns?: AddOnAtBooking[];
    durationMinutes: number;
    scheduledDate: string;
    startTime: string;
    /** Stored on `bookings.customer_notes` only (not merged into `customers.notes`). */
    bookingCustomerNotes?: string | null;
    /** Server-derived origin. Required on every new appointment. */
    bookingSource: BookingSource;
    /** Signed-in owner or teammate. Omit for customer and system creates. */
    createdByUserId?: string | null;
  }
): Promise<{ id: string }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const { data: customerRow, error: loadErr } = await db
    .from('customers')
    .select('id, business_id, full_name, phone, email, email_normalized, notes')
    .eq('id', payload.customerId)
    .eq('business_id', payload.businessId)
    .maybeSingle();

  if (loadErr) {
    throw loadErr;
  }
  if (!customerRow) {
    throw new Error('Customer not found for booking');
  }

  const c = customerRow as {
    full_name?: string | null;
    phone?: string | null;
    email?: string | null;
    email_normalized?: string | null;
  };

  const emailRaw = (c.email_normalized ?? c.email ?? '').trim();
  const fromPrior = await loadLatestBookingCustomerSnapshotForCustomer(
    db,
    payload.businessId,
    payload.customerId
  );

  const customer: CustomerFormData = {
    fullName: (c.full_name ?? '').trim() || 'Customer',
    email: emailRaw,
    phone: (c.phone ?? '').trim(),
    streetAddress: fromPrior?.streetAddress ?? '',
    unitApt: fromPrior?.unitApt ?? '',
    city: fromPrior?.city ?? '',
    state: fromPrior?.state ?? '',
    zip: fromPrior?.zip ?? '',
    vehicleYear: fromPrior?.vehicleYear ?? '',
    vehicleMake: fromPrior?.vehicleMake ?? '',
    vehicleModel: fromPrior?.vehicleModel ?? '',
    petName: '',
    petSpecies: '',
    petBreed: '',
    petSize: '',
    notes: (payload.bookingCustomerNotes ?? '').trim(),
  };

  const addonDetails =
    payload.selectedAddOns?.length && payload.selectedAddOns.length > 0
      ? payload.selectedAddOns
      : null;

  const provisionalVisitId = crypto.randomUUID();

  const row: CreateBookingPayload = {
    business_id: payload.businessId,
    business_slug: payload.businessSlug || null,
    booking_source: payload.bookingSource,
    referral_source: null,
    website_embed_mode: null,
    service_id: payload.serviceId ?? null,
    service_name: payload.serviceName.trim(),
    service_price_cents: payload.servicePriceCents ?? null,
    addon_details: addonDetails,
    duration_minutes: payload.durationMinutes,
    scheduled_date: payload.scheduledDate,
    start_time: payload.startTime.trim(),
    ...mapCustomerToRow(customer),
    customer_id: payload.customerId,
    service_location_type: null,
    visit_id: provisionalVisitId,
    visit_job_index: 0,
    visit_job_count: 1,
    job_details: null,
    ...bookingDiscountColumnsFromSnapshot(null),
    created_by_user_id: payload.createdByUserId?.trim() || null,
  };

  const { data, error } = await db
    .from(TABLE)
    .insert(row)
    .select('id, customer_id')
    .single();

  if (error) {
    throw error;
  }

  if (!data?.customer_id) {
    throw new Error('Booking was created without customer_id');
  }

  const bookingId = data.id as string;
  await db.from(TABLE).update({ visit_id: bookingId }).eq('id', bookingId);
  await ensureAppointmentHubLink(supabase, {
    visitId: bookingId,
    businessId: payload.businessId,
  });

  return { id: bookingId };
}

/**
 * Inserts `booking_payments` for bookings created via POST /api/public/bookings
 * (pay in person, payments off, or $0 confirm). Card-paid bookings get their row
 * from the Stripe webhook instead.
 */
export async function insertBookingPaymentsRowForNoCheckoutPublicBooking(
  supabase: SupabaseClient<Database>,
  args: {
    bookingId: string;
    businessId: string;
    totalAmountCents: number;
    currency: string;
    paymentsEnabled: boolean;
    checkoutMode: string | null | undefined;
    /** When `checkout_mode` is `customer_choice`, the customer's chosen path. */
    clientPaymentMethod?: PublicBookingNoCheckoutPaymentMethod | null;
    taxRateBps?: number;
    taxCents?: number;
    /** Owner create: hold the visit until this deposit is paid on the hub. */
    ownerDeposit?: {
      depositType: 'fixed' | 'percent';
      depositValue: number;
      requiredOnlineAmountCents: number;
    } | null;
  }
): Promise<void> {
  const total = Math.max(0, Math.round(args.totalAmountCents));
  const cur = /^[a-z]{3}$/.test(args.currency.trim().toLowerCase())
    ? args.currency.trim().toLowerCase()
    : 'usd';
  const ownerDeposit = args.ownerDeposit ?? null;
  const ownerDepositCents = ownerDeposit
    ? Math.max(0, Math.round(ownerDeposit.requiredOnlineAmountCents))
    : 0;

  let paymentMethodSelected: PublicBookingNoCheckoutPaymentMethod = 'none';
  if (args.clientPaymentMethod === 'membership') {
    paymentMethodSelected = 'membership';
  } else if (ownerDepositCents > 0) {
    paymentMethodSelected = 'none';
  } else {
    const mode = String(args.checkoutMode ?? '').trim();
    if (!args.paymentsEnabled || !mode) {
      paymentMethodSelected = 'none';
    } else if (mode === 'in_person') {
      paymentMethodSelected = 'pay_in_person';
    } else if (mode === 'customer_choice') {
      paymentMethodSelected =
        args.clientPaymentMethod === 'pay_in_person' ? 'pay_in_person' : 'none';
    } else {
      paymentMethodSelected = 'none';
    }
  }

  const paymentStatus =
    ownerDepositCents > 0
      ? 'awaiting_payment'
      : paymentMethodSelected === 'pay_in_person' && total > 0
        ? 'awaiting_payment'
        : 'not_required';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).from('booking_payments').insert({
    booking_id: args.bookingId,
    business_id: args.businessId,
    provider: 'none',
    payment_status: paymentStatus,
    payment_method_selected: paymentMethodSelected,
    currency: cur,
    total_amount_cents: total,
    required_online_amount_cents: ownerDepositCents,
    paid_online_amount_cents: 0,
    remaining_amount_cents: total,
    deposit_type:
      ownerDepositCents > 0 ? (ownerDeposit?.depositType ?? null) : null,
    deposit_value:
      ownerDepositCents > 0 ? (ownerDeposit?.depositValue ?? null) : null,
    last_checkout_session_id: null,
    paid_at: null,
    tax_rate_bps: Math.max(0, Math.round(args.taxRateBps ?? 0)),
    tax_cents: Math.max(0, Math.round(args.taxCents ?? 0)),
  });

  if (error) {
    throw error;
  }
}

/**
 * Lists all bookings for a business (owner view). Prefer
 * `listBookingsForOwner` on the dashboard API so the query stays bounded.
 */
export async function listBookingsForBusiness(
  supabase: SupabaseClient<Database>,
  businessId: string
): Promise<Awaited<ReturnType<typeof hydrateBookingRowsForDisplay>>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .select('*')
    .eq('business_id', businessId)
    .order('scheduled_date', { ascending: false })
    .order('start_time', { ascending: false });

  if (error) {
    throw error;
  }

  return hydrateBookingRowsForDisplay(
    supabase,
    businessId,
    (data ?? []) as BookingRow[]
  );
}

export type BookingStatusUpdate = 'completed' | 'cancelled';

/**
 * Updates a booking's status. Owner sessions can rely on RLS. After a
 * permission check, pass the service-role client and `businessId` so the
 * update stays on that shop. Returns null when the row is missing.
 */
export async function updateBookingStatus(
  supabase: SupabaseClient<Database>,
  bookingId: string,
  status: BookingStatusUpdate,
  businessId?: string
): Promise<BookingRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from(TABLE)
    .update({ status })
    .eq('id', bookingId);
  if (businessId) {
    query = query.eq('business_id', businessId);
  }
  const { data, error } = await query.select().maybeSingle();

  if (error) {
    throw error;
  }

  const row = data as BookingRow | null;
  if (row && status === 'cancelled') {
    try {
      const { clearMembershipPeriodVisitForBooking } = await import(
        '@/features/subscriptions/server/clearMembershipPeriodVisitForBooking'
      );
      await clearMembershipPeriodVisitForBooking({
        businessId: String(row.business_id ?? ''),
        bookingId: String(row.id ?? bookingId),
      });
    } catch {
      // Membership unlink is best-effort; cancel already succeeded.
    }

    try {
      const { notifyCustomerAvailabilityBookingCanceled } = await import(
        '@/features/availability/services/notifyCustomerAvailabilityBookingCanceled'
      );
      await notifyCustomerAvailabilityBookingCanceled(supabase, row);
    } catch {
      // Customer email and SMS are best-effort; cancel already succeeded.
    }
  }

  return row;
}

export type RescheduleBookingForOwnerResult =
  | { ok: true; row: BookingRow }
  | { ok: false; error: string; httpStatus: number };

/**
 * A second reschedule that lost the race: the row is already confirmed on the
 * requested slot, so the caller should succeed without sending again.
 */
async function loadBookingAlreadyAtSlot(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  params: {
    businessId: string;
    bookingId: string;
    scheduledDate: string;
    startTimeHHmm: string;
  }
): Promise<BookingRow | null> {
  const { data, error } = await db
    .from(TABLE)
    .select('*')
    .eq('id', params.bookingId)
    .eq('business_id', params.businessId)
    .maybeSingle();

  if (error || !data) return null;

  const current = data as BookingRow;
  const onRequestedSlot =
    String(current.status ?? '').trim() === 'confirmed' &&
    String(current.scheduled_date ?? '').trim() === params.scheduledDate &&
    wallClockHHmm(String(current.start_time ?? '')) === params.startTimeHHmm;

  return onRequestedSlot ? current : null;
}

/**
 * Moves a confirmed booking to a new date/time after calendar validation.
 * When the slot actually changes, emails and texts the customer (best-effort).
 * Caller must pass `businessId` from the authenticated owner context.
 * Web and mobile both reach this through PATCH /api/availability/bookings/[id].
 */
export async function rescheduleBookingForOwner(
  supabase: SupabaseClient<Database>,
  params: {
    businessId: string;
    bookingId: string;
    scheduledDate: string;
    startTimeHHmm: string;
  }
): Promise<RescheduleBookingForOwnerResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const { data: row, error: loadErr } = await db
    .from(TABLE)
    .select('*')
    .eq('id', params.bookingId.trim())
    .eq('business_id', params.businessId)
    .maybeSingle();

  if (loadErr) {
    console.error('[rescheduleBookingForOwner] load', loadErr);
    return {
      ok: false,
      error: 'Could not load this booking. Please try again.',
      httpStatus: 500,
    };
  }

  if (!row) {
    return { ok: false, error: 'Booking not found.', httpStatus: 404 };
  }

  const status = String((row as BookingRow).status ?? '').trim();
  if (status !== 'confirmed') {
    return {
      ok: false,
      error: 'Only confirmed appointments can be rescheduled.',
      httpStatus: 409,
    };
  }

  const durationMinutes = Math.max(
    1,
    Math.round(Number((row as BookingRow).duration_minutes ?? 60))
  );

  const slot = await validateOwnerBookingSlot(supabase, {
    businessId: params.businessId,
    scheduledDate: params.scheduledDate.trim(),
    startTimeHHmm: params.startTimeHHmm.trim(),
    durationMinutes,
    excludeBookingId: params.bookingId.trim(),
    allowExistingBookingOverlap: true,
  });

  if (!slot.ok) {
    return {
      ok: false,
      error: ownerBookingSlotValidationMessage(slot.code),
      httpStatus: 409,
    };
  }

  const scheduledDate = params.scheduledDate.trim();
  const previousScheduledDate = String(
    (row as BookingRow).scheduled_date ?? ''
  ).trim();
  const previousStartTimeStored = String(
    (row as BookingRow).start_time ?? ''
  ).trim();
  const previousStartTime = wallClockHHmm(previousStartTimeStored);
  const nextStartTime = wallClockHHmm(params.startTimeHHmm);
  const slotChanged =
    previousScheduledDate !== scheduledDate ||
    previousStartTime !== nextStartTime;

  const ownerHasPro = await ownerHasProAccessForBusiness(
    supabase,
    params.businessId
  );
  const discountColumns = await resolveDiscountColumnsForReschedule(supabase, {
    businessId: params.businessId,
    ownerHasPro,
    bookingId: params.bookingId.trim(),
    scheduledDateYmd: scheduledDate,
    booking: row as BookingRow,
  });

  const { data: updated, error: updateErr } = await db
    .from(TABLE)
    .update({
      scheduled_date: scheduledDate,
      start_time: nextStartTime,
      ...discountColumns,
    })
    .eq('id', params.bookingId.trim())
    .eq('business_id', params.businessId)
    .eq('status', 'confirmed')
    .eq('scheduled_date', previousScheduledDate)
    .eq('start_time', previousStartTimeStored)
    .select()
    .maybeSingle();

  if (updateErr) {
    console.error('[rescheduleBookingForOwner] update', updateErr);
    return {
      ok: false,
      error: 'Could not save the new time. Please try again.',
      httpStatus: 500,
    };
  }

  if (!updated) {
    const alreadyMoved = await loadBookingAlreadyAtSlot(db, {
      businessId: params.businessId,
      bookingId: params.bookingId.trim(),
      scheduledDate,
      startTimeHHmm: nextStartTime,
    });
    if (alreadyMoved) {
      return { ok: true, row: alreadyMoved };
    }
    return {
      ok: false,
      error: 'That booking is no longer confirmed or was removed.',
      httpStatus: 409,
    };
  }

  if (slotChanged) {
    try {
      const { notifyCustomerAvailabilityBookingRescheduled } = await import(
        '@/features/availability/services/notifyCustomerAvailabilityBookingRescheduled'
      );
      await notifyCustomerAvailabilityBookingRescheduled(supabase, {
        booking: updated as BookingRow,
        previousScheduledDate,
        previousStartTime,
      });
    } catch {
      // Customer notice is best-effort; the new time is already saved.
    }
  }

  return { ok: true, row: updated as BookingRow };
}

export type DeleteBookingForOwnerResult =
  | { ok: true }
  | { ok: false; error: string; httpStatus: number };

/**
 * Permanently deletes a booking on this shop. Related payment and invite
 * rows cascade via FK. After a permission check, pass the service-role client.
 */
export async function deleteBookingForOwner(
  supabase: SupabaseClient<Database>,
  params: { businessId: string; bookingId: string }
): Promise<DeleteBookingForOwnerResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const bookingId = params.bookingId.trim();
  const businessId = params.businessId.trim();

  const { data: existing, error: loadErr } = await db
    .from(TABLE)
    .select('id')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (loadErr) {
    console.error('[deleteBookingForOwner] load', loadErr);
    return {
      ok: false,
      error: 'Could not load this booking. Please try again.',
      httpStatus: 500,
    };
  }

  if (!existing) {
    return { ok: false, error: 'Booking not found.', httpStatus: 404 };
  }

  try {
    const { clearMembershipPeriodVisitForBooking } = await import(
      '@/features/subscriptions/server/clearMembershipPeriodVisitForBooking'
    );
    await clearMembershipPeriodVisitForBooking({
      businessId,
      bookingId,
    });
  } catch {
    // Best-effort; delete may still proceed.
  }

  const { error: deleteErr } = await db
    .from(TABLE)
    .delete()
    .eq('id', bookingId)
    .eq('business_id', businessId);

  if (deleteErr) {
    console.error('[deleteBookingForOwner] delete', deleteErr);
    return {
      ok: false,
      error: 'Could not delete this booking. Please try again.',
      httpStatus: 500,
    };
  }

  return { ok: true };
}
