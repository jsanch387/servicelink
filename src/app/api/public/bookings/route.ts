/**
 * POST /api/public/bookings
 *
 * Creates a V2 (availability) booking. Public endpoint.
 * Owner dashboard / mobile owner booking (`ownerManualBooking`) requires auth
 * for the same business as `businessId`:
 * - Web: Supabase session cookies
 * - Mobile: `Authorization: Bearer <Supabase access_token>` (same body as web)
 * Otherwise resolves business by slug only (customer self-serve).
 */

import { resolvePublicBookingFreeTierGate } from '@/features/availability/booking/server/publicBookingFreeTierCap';
import { WEBSITE_BOOKING_REFERRAL_SOURCE } from '@/features/booking-attribution/constants';
import { readWebsiteEmbedBookingClaim } from '@/features/website-embed/server/websiteEmbedBookingToken';
import type { CreateBookingRequest } from '@/features/availability/booking/types';
import {
  bookingCustomerPayloadErrorMessage,
  coerceCustomerFormData,
  normalizeBookingCustomerInput,
} from '@/features/availability/booking/utils/bookingCustomerFieldLimits';
import { coerceBookingCents } from '@/features/availability/booking/utils/coerceBookingCents';
import { SLOT_BLOCKING_BOOKING_STATUSES } from '@/features/availability/booking/constants';
import {
  PUBLIC_BOOKING_MAX_JOBS,
  PUBLIC_BOOKING_MAX_JOBS_MESSAGE,
} from '@/features/availability/booking/constants/publicBookingJobs';
import {
  isPetRelatedBusinessType,
  isVehicleRelatedBusinessType,
} from '@/constants/businessTypes';
import { isJobVehicleComplete } from '@/features/availability/booking/utils/visitJobVehicles';
import { isJobPetComplete } from '@/features/availability/booking/utils/visitJobPets';
import {
  appointmentFitsSameDay,
  appointmentServiceNameSummary,
  jobGrossCents,
  normalizeStartTimeHHmm,
  parseOwnerManualBookingJobs,
  sumJobDurationMinutes,
  sumJobGrossCents,
  toBookingJobDetails,
  type OwnerManualBookingJobInput,
} from '@/features/availability/booking/utils/ownerManualBookingJobs';
import { appointmentMoneyFieldsFromJobs } from '@/features/availability/booking/utils/resolveBookingLineSubtotalCents';
import type { ExistingBooking } from '@/features/availability/booking/types';
import { shouldRejectExistingBookingOverlap } from '@/features/availability/booking/utils/shouldRejectExistingBookingOverlap';
import {
  bookingOverlapsExistingBookings,
  bookingOverlapsTimeOff,
} from '@/features/availability/booking/utils/slotGeneration';
import { bufferTimeToMinutes } from '@/features/availability/utils/bufferTime';
import {
  getPublicBookingRequestId,
  logBookingTransaction,
} from '@/features/availability/server/publicBookingRouteLog';
import { getAvailabilityForBusiness } from '@/features/availability/services/availabilityService';
import {
  createBooking,
  insertBookingPaymentsRowForNoCheckoutPublicBooking,
} from '@/features/availability/services/bookingService';
import { enforceFreeTierBookingCapBeforeCreate } from '@/features/availability/services/enforceFreeTierBookingCapBeforeCreate';
import {
  isSlotAllowedByLeadTime,
  resolvePublicBookingLeadTimeZone,
} from '@/features/availability/utils/minimumNotice';
import { resolveAppointmentHubUrl } from '@/features/appointment-hub/server/resolveAppointmentHubUrl';
import { notifyCustomerAppointmentRequestReceived } from '@/features/availability/services/notifyCustomerAppointmentRequestReceived';
import { notifyOwnerForAvailabilityBookingCreated } from '@/features/availability/services/notifyOwnerForAvailabilityBookingCreated';
import { loadCustomerSmsOptIn } from '@/features/customer-management/server/loadCustomerSmsOptIn';
import {
  parseStoredTimeOffBlocks,
  toTimeOffIntervalFields,
} from '@/features/availability/types/blockTime';
import { linkMembershipPeriodVisit } from '@/features/subscriptions/server/linkMembershipPeriodVisit';
import { bookingReferralSourceForBusiness } from '@/features/booking-attribution/server/bookingReferralCookie';
import { isPublicBusinessSlugVisible } from '@/features/business-profile/server/publicBusinessSlugVisibility';
import {
  publicBookingPolicyError,
  resolvePublicBookingPolicy,
} from '@/features/business-profile/utils/bookingPolicy';
import {
  buildPublicBookingServiceLocation,
  customerUsesShopAddress,
  resolveEffectiveCustomerServiceLocation,
} from '@/features/business-profile/utils/publicServiceLocation';
import { prefillCustomerWithShopAddress } from '@/features/availability/booking/utils/bookingServiceLocationFlow';
import {
  clientServiceLocationChoice,
  resolvePersistedBookingServiceLocationType,
  validateServiceLocationTypeInput,
} from '@/features/availability/booking/utils/resolveBookingServiceLocationType';
import { buildAvailabilityBookingEmailServiceLocation } from '@/features/email/availability-booking-notification/buildAvailabilityBookingEmailServiceLocation';
import { buildPublicBookingNoCheckoutPaymentSummary } from '@/features/email/availability-booking-notification/buildAvailabilityBookingPaymentSummary';
import {
  sendAvailabilityBookingCustomerConfirmationEmail,
  type AvailabilityBookingEmailJob,
  type AvailabilityBookingNotificationPayload,
  type AvailabilityBookingPaymentSummary,
} from '@/features/email';
import {
  buildBookingConfirmedSms,
  buildBookingDepositRequiredSms,
  sendAndRecordSms,
} from '@/features/sms';
import { resolveBookingDiscountSnapshot } from '@/features/marketing/server/resolveBookingDiscountSnapshot';
import type { BookingDiscountSnapshot } from '@/features/marketing/server/bookingDiscountSnapshot';
import { promoDiscountResolveErrorMessage } from '@/features/marketing/utils/promoDiscountResolveErrorMessage';
import { normalizeEnteredPromoCode } from '@/features/marketing/server/resolveBookingPromoDiscountSnapshot';
import { prepareOwnerCreateDeposit } from '@/features/availability/booking/server/prepareOwnerCreateDeposit';
import {
  quotePublicBookingSalesTax,
  salesTaxEmailLine,
} from '@/features/availability/booking/utils/publicBookingSalesTax';
import { paymentSettingsOf } from '@/features/payments/server/paymentSettingsQuery';
import { requireBusinessPermission } from '@/features/team/server/requireBusinessPermission';
import { businessHasAnyBooking } from '@/features/onboarding-v3/server/businessHasTestBooking';
import { OWNER_TEST_BOOKING_COOKIE } from '@/features/onboarding-v3/ownerTestBooking';
import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { assertPublicBookingsRateLimits } from '@/server/rateLimit/publicApiRateLimit';
import { supabaseErrorForLogs } from '@/server/logging/structuredLog';
import { NextRequest, NextResponse } from 'next/server';

function publicBookingStoredTax(args: {
  /** Membership visits are covered. Tax stays off even when the switch is on. */
  membershipCovered: boolean;
  paySettings: {
    tax_enabled?: boolean;
    tax_rate_bps?: number | null;
  } | null;
  priceAfterDiscountCents: number;
}) {
  return quotePublicBookingSalesTax({
    priceAfterDiscountCents: args.priceAfterDiscountCents,
    taxEnabled:
      !args.membershipCovered && args.paySettings?.tax_enabled === true,
    taxRateBps:
      typeof args.paySettings?.tax_rate_bps === 'number'
        ? args.paySettings.tax_rate_bps
        : 0,
  });
}

function ownerDepositPaymentSummary(input: {
  depositCents: number;
  totalCents: number;
  currency: string;
}): AvailabilityBookingPaymentSummary {
  const currency = /^[a-z]{3}$/.test(input.currency.trim().toLowerCase())
    ? input.currency.trim().toLowerCase()
    : 'usd';
  const fmt = (cents: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(Math.max(0, cents) / 100);
  return {
    title: 'Payment',
    rows: [
      { label: 'Deposit due', value: fmt(input.depositCents) },
      {
        label: 'Due at visit',
        value: fmt(Math.max(0, input.totalCents - input.depositCents)),
      },
    ],
    note: 'Pay the deposit to hold this appointment.',
  };
}

function ownerDepositInsert(
  deposit: {
    depositType: 'fixed' | 'percent';
    depositValue: number;
    depositCents: number;
  } | null
) {
  if (!deposit) return null;
  return {
    depositType: deposit.depositType,
    depositValue: deposit.depositValue,
    requiredOnlineAmountCents: deposit.depositCents,
  };
}

function publicBookingJson(
  requestId: string,
  body: unknown,
  status: number,
  clearOwnerTestCookie = false
): NextResponse {
  const response = NextResponse.json(body, {
    status,
    headers: {
      'X-Request-ID': requestId,
      'Cache-Control': 'no-store',
    },
  });
  if (clearOwnerTestCookie) {
    response.cookies.set(OWNER_TEST_BOOKING_COOKIE, '', {
      path: '/',
      maxAge: 0,
    });
  }
  return response;
}

export async function POST(request: NextRequest) {
  const requestId = getPublicBookingRequestId(request);
  try {
    const body = (await request.json()) as CreateBookingRequest;
    const ownerManualBooking = body.ownerManualBooking === true;
    /** Public only — persist + gate confirmation SMS. Owner omits so CRM preference stays. */
    const publicSmsOptIn = ownerManualBooking
      ? undefined
      : body.agreedToNotifications === false
        ? false
        : true;
    const hasJobsArray = Array.isArray(body.jobs);

    let parsedJobs: OwnerManualBookingJobInput[] | null = null;
    if (hasJobsArray) {
      const parsed = parseOwnerManualBookingJobs(body.jobs);
      if (!parsed.ok) {
        return publicBookingJson(
          requestId,
          { success: false, error: parsed.error },
          400
        );
      }
      // Public customers: catalog services only, capped at UI max.
      if (!ownerManualBooking) {
        if (parsed.jobs.length > PUBLIC_BOOKING_MAX_JOBS) {
          return publicBookingJson(
            requestId,
            { success: false, error: PUBLIC_BOOKING_MAX_JOBS_MESSAGE },
            400
          );
        }
        const missingCatalog = parsed.jobs.findIndex(j => !j.serviceId);
        if (missingCatalog >= 0) {
          return publicBookingJson(
            requestId,
            {
              success: false,
              error: `Job ${missingCatalog + 1}: catalog service is required`,
            },
            400
          );
        }
      }
      parsedJobs = parsed.jobs;
    }

    if (!body.businessSlug?.trim()) {
      return publicBookingJson(
        requestId,
        { success: false, error: 'Business slug is required' },
        400
      );
    }

    const rateLimited = await assertPublicBookingsRateLimits(
      request,
      body.businessSlug.trim()
    );
    if (rateLimited) return rateLimited;

    if (!parsedJobs) {
      if (!body.serviceName?.trim()) {
        return publicBookingJson(
          requestId,
          { success: false, error: 'Service name is required' },
          400
        );
      }
      if (
        typeof body.durationMinutes !== 'number' ||
        body.durationMinutes < 1
      ) {
        return publicBookingJson(
          requestId,
          { success: false, error: 'Duration is required' },
          400
        );
      }
    }
    if (
      !body.scheduledDate?.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.scheduledDate)
    ) {
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: 'Valid scheduled date (YYYY-MM-DD) is required',
        },
        400
      );
    }
    if (!body.startTime?.trim() || !/^\d{1,2}:\d{2}$/.test(body.startTime)) {
      return publicBookingJson(
        requestId,
        { success: false, error: 'Valid start time (HH:mm) is required' },
        400
      );
    }

    let coercedCustomer = coerceCustomerFormData(body.customer);
    // Per-job vehicle lives on jobs[]. Ignore customer vehicle when jobs present.
    if (parsedJobs) {
      coercedCustomer = {
        ...coercedCustomer,
        vehicleYear: '',
        vehicleMake: '',
        vehicleModel: '',
        petName: '',
        petSpecies: '',
        petBreed: '',
        petSize: '',
      };
    }

    let ownerAuthMethod: 'bearer' | 'cookie' | 'public' = 'public';
    let createdByUserId: string | null = null;
    let isOwnerTestBooking = false;

    const supabase = createSupabaseAdminClient();

    const { data: profile, error: profileError } = await supabase
      .from('business_profiles')
      .select(
        'id, business_slug, business_name, profile_id, free_bookings_count, service_location_mode, service_area, business_zip, shop_street_address, shop_unit, shop_city, shop_state, shop_zip, business_type, booking_policy_enabled, booking_policy_text'
      )
      .eq('business_slug', body.businessSlug.trim())
      .single();

    if (profileError || !profile) {
      return publicBookingJson(
        requestId,
        { success: false, error: 'Business not found' },
        404
      );
    }

    if (
      !(await isPublicBusinessSlugVisible(supabase, body.businessSlug.trim()))
    ) {
      return publicBookingJson(
        requestId,
        { success: false, error: 'Business not found' },
        404
      );
    }

    const policyError = publicBookingPolicyError({
      ownerManualBooking,
      agreedToPolicy: body.agreedToPolicy === true,
      policyRequired: resolvePublicBookingPolicy(profile) != null,
    });
    if (policyError) {
      return publicBookingJson(
        requestId,
        { success: false, error: policyError },
        400
      );
    }

    const serviceLocation = buildPublicBookingServiceLocation(
      profile as Parameters<typeof buildPublicBookingServiceLocation>[0]
    );

    if (
      body.serviceLocationType !== undefined &&
      body.serviceLocationType !== null &&
      body.serviceLocationType !== 'mobile' &&
      body.serviceLocationType !== 'shop'
    ) {
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: 'serviceLocationType must be mobile or shop',
        },
        400
      );
    }

    if (
      body.serviceLocationType === 'mobile' ||
      body.serviceLocationType === 'shop'
    ) {
      const typeValidation = validateServiceLocationTypeInput(
        body.serviceLocationType,
        serviceLocation.mode
      );
      if (!typeValidation.ok) {
        return publicBookingJson(
          requestId,
          { success: false, error: typeValidation.error },
          400
        );
      }
    }

    const clientLocationChoice = clientServiceLocationChoice(body);
    const locationResolved = resolveEffectiveCustomerServiceLocation(
      serviceLocation.mode,
      clientLocationChoice
    );
    if (locationResolved.error || !locationResolved.effective) {
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: locationResolved.error ?? 'Invalid service location',
        },
        400
      );
    }

    if (
      customerUsesShopAddress(
        serviceLocation.mode,
        locationResolved.effective
      ) &&
      !serviceLocation.hasCompleteShopAddress
    ) {
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: 'This business has not finished setting up their shop address',
        },
        400
      );
    }

    const requireCustomerAddress = !customerUsesShopAddress(
      serviceLocation.mode,
      locationResolved.effective
    );

    const requireVehicleFields =
      !ownerManualBooking &&
      isVehicleRelatedBusinessType(
        (profile as { business_type?: string | null }).business_type
      );
    const requirePetFields =
      !ownerManualBooking &&
      isPetRelatedBusinessType(
        (profile as { business_type?: string | null }).business_type
      );

    if (requireVehicleFields && parsedJobs) {
      const incompleteJob = parsedJobs.findIndex(
        job => !isJobVehicleComplete(job.vehicle)
      );
      if (incompleteJob >= 0) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: `Job ${incompleteJob + 1}: vehicle year, make, and model are required`,
          },
          400
        );
      }
    }

    if (requirePetFields && parsedJobs) {
      const incompleteJob = parsedJobs.findIndex(
        job => !isJobPetComplete(job.pet ?? {})
      );
      if (incompleteJob >= 0) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: `Job ${incompleteJob + 1}: pet name, species, breed, and size are required`,
          },
          400
        );
      }
    }

    const customerPayloadErr = bookingCustomerPayloadErrorMessage(
      coercedCustomer,
      {
        requireCustomerAddress,
        // Multi-job vehicles live on jobs[]; only require top-level for single-job.
        requireVehicleFields: requireVehicleFields && !parsedJobs,
        requirePetFields: requirePetFields && !parsedJobs,
      }
    );
    if (customerPayloadErr) {
      return publicBookingJson(
        requestId,
        { success: false, error: customerPayloadErr },
        400
      );
    }

    let sanitizedCustomer = normalizeBookingCustomerInput(coercedCustomer);
    if (!requireCustomerAddress) {
      sanitizedCustomer = normalizeBookingCustomerInput(
        prefillCustomerWithShopAddress(sanitizedCustomer, serviceLocation)
      );
    }

    if (ownerManualBooking) {
      if (!body.businessId?.trim()) {
        return publicBookingJson(
          requestId,
          { success: false, error: 'Business id is required' },
          400
        );
      }
      const auth = await getAuthenticatedUser(request);
      if ('error' in auth) {
        logBookingTransaction(requestId, 'warn', 'owner_auth', {
          http: auth.status,
        });
        return publicBookingJson(
          requestId,
          { success: false, error: auth.error },
          auth.status
        );
      }
      const resolved = await requireBusinessPermission(
        auth.supabase,
        'bookings.write'
      );
      if (!resolved.ok) {
        logBookingTransaction(requestId, 'warn', 'owner_business', {
          http: resolved.status,
        });
        return publicBookingJson(
          requestId,
          { success: false, error: resolved.error },
          resolved.status
        );
      }
      if (resolved.businessId !== body.businessId.trim()) {
        logBookingTransaction(requestId, 'warn', 'owner_forbidden', {});
        return publicBookingJson(
          requestId,
          { success: false, error: 'Forbidden' },
          403
        );
      }
      ownerAuthMethod = auth.authMethod;
      createdByUserId = auth.user.id;
    }

    const p = profile as {
      id: string;
      business_slug: string | null;
      business_name: string | null;
      profile_id: string | null;
      free_bookings_count: number | null;
    };
    const businessId = p.id;
    const businessSlug = p.business_slug ?? body.businessSlug.trim();
    const businessDisplayName = p.business_name?.trim() || businessSlug;
    const profileId = p.profile_id ?? null;

    if (!body.businessId?.trim() || body.businessId.trim() !== businessId) {
      return publicBookingJson(
        requestId,
        { success: false, error: 'Invalid request' },
        400
      );
    }

    // The first public booking is the practice appointment, signed in or not.
    // A later visit, including Book a test appointment, counts toward the five.
    if (
      !ownerManualBooking &&
      !(await businessHasAnyBooking(supabase, businessId))
    ) {
      isOwnerTestBooking = true;
    }

    if (!isOwnerTestBooking) {
      const cap = await enforceFreeTierBookingCapBeforeCreate(supabase, {
        id: businessId,
        profile_id: profileId,
        free_bookings_count: p.free_bookings_count,
      });
      if (!cap.ok) {
        return publicBookingJson(
          requestId,
          { success: false, error: cap.message },
          403
        );
      }
    }

    const availabilityRow = await getAvailabilityForBusiness(
      supabase,
      businessId
    );
    const websiteEmbed = ownerManualBooking
      ? ({ status: 'absent' } as const)
      : readWebsiteEmbedBookingClaim({
          token: body.websiteEmbedToken,
          businessSlug,
        });
    if (websiteEmbed.status === 'invalid') {
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: 'Please refresh the page and send your request again.',
        },
        400
      );
    }
    const appointmentRequest =
      !ownerManualBooking &&
      (websiteEmbed.status === 'valid' ||
        (!isOwnerTestBooking &&
          availabilityRow?.public_booking_approval_required === true));
    const websiteReferral =
      websiteEmbed.status === 'valid' ? WEBSITE_BOOKING_REFERRAL_SOURCE : null;
    const websiteEmbedMode =
      websiteEmbed.status === 'valid' ? websiteEmbed.mode : null;
    const durationMinutes = parsedJobs
      ? sumJobDurationMinutes(parsedJobs)
      : body.durationMinutes!;

    if (!ownerManualBooking) {
      const timeOffIntervals = parseStoredTimeOffBlocks(
        availabilityRow?.time_off_blocks
      ).map(toTimeOffIntervalFields);
      if (
        bookingOverlapsTimeOff(
          body.scheduledDate,
          body.startTime.trim(),
          durationMinutes,
          timeOffIntervals
        )
      ) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'That time is not available. Please choose another slot.',
          },
          409
        );
      }

      if (
        !isSlotAllowedByLeadTime(
          body.scheduledDate,
          body.startTime.trim(),
          availabilityRow?.minimum_notice,
          { timeZone: resolvePublicBookingLeadTimeZone(body.timeZone) }
        )
      ) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'That time is too soon to book. Please choose a later slot.',
          },
          409
        );
      }
    }

    if (shouldRejectExistingBookingOverlap(ownerManualBooking)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: dayBookings, error: dayBookErr } = await (supabase as any)
        .from('bookings')
        .select('scheduled_date, start_time, duration_minutes')
        .eq('business_id', businessId)
        .eq('scheduled_date', body.scheduledDate)
        .in('status', [...SLOT_BLOCKING_BOOKING_STATUSES]);

      if (dayBookErr) {
        logBookingTransaction(requestId, 'warn', 'load_day_bookings', {
          code: dayBookErr.code ?? 'unknown',
        });
        return publicBookingJson(
          requestId,
          {
            success: false,
            error:
              'We could not verify availability. Please try again in a moment.',
          },
          503
        );
      }

      const existingForOverlap: ExistingBooking[] = (dayBookings ?? []).map(
        (r: {
          scheduled_date?: string;
          start_time?: string;
          duration_minutes?: number;
        }) => ({
          date: String(r.scheduled_date ?? '').trim(),
          startTime: String(r.start_time ?? '')
            .trim()
            .slice(0, 5),
          durationMinutes: Math.max(
            1,
            Math.round(Number(r.duration_minutes ?? 60))
          ),
        })
      );

      if (
        bookingOverlapsExistingBookings(
          body.scheduledDate,
          body.startTime.trim(),
          durationMinutes,
          existingForOverlap,
          bufferTimeToMinutes(availabilityRow?.buffer_time)
        )
      ) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'That time was just booked. Please pick another slot.',
          },
          409
        );
      }
    }

    const { ownerHasPro } = await resolvePublicBookingFreeTierGate(supabase, {
      profileId,
      freeBookingsCount: p.free_bookings_count,
    });
    const { data: paymentSettingsRow, error: paymentSettingsError } =
      await paymentSettingsOf(supabase)
        .select(
          'payments_enabled, checkout_mode, currency, tax_enabled, tax_rate_bps, deposit_type, deposit_value, deposits_enabled'
        )
        .eq('business_id', businessId)
        .maybeSingle();

    if (paymentSettingsError) {
      logBookingTransaction(requestId, 'warn', 'pay_settings', {
        code: paymentSettingsError.code ?? 'unknown',
      });
    }

    const paySettings = paymentSettingsRow as {
      payments_enabled?: boolean;
      checkout_mode?: string | null;
      currency?: string | null;
      tax_enabled?: boolean;
      tax_rate_bps?: number | null;
      deposit_type?: string | null;
      deposit_value?: number | null;
      deposits_enabled?: boolean | null;
    } | null;
    const ownerDepositType =
      paySettings?.deposit_type === 'fixed' ? 'fixed' : 'percent';
    const ownerDepositValueRaw = Number(paySettings?.deposit_value);
    const ownerDepositValue = Number.isFinite(ownerDepositValueRaw)
      ? Math.max(0, Math.round(ownerDepositValueRaw))
      : 0;

    const rawClientPm = body.paymentMethodSelected;
    const clientPaymentMethod =
      rawClientPm === 'pay_in_person' ||
      rawClientPm === 'pay_now' ||
      rawClientPm === 'none' ||
      rawClientPm === 'membership'
        ? rawClientPm
        : null;
    const membershipIdForPayment =
      ownerManualBooking && typeof body.membershipId === 'string'
        ? body.membershipId.trim()
        : '';
    const paymentMethodForInsert =
      membershipIdForPayment || clientPaymentMethod === 'membership'
        ? ('membership' as const)
        : clientPaymentMethod;

    const persistedServiceLocationType =
      resolvePersistedBookingServiceLocationType({
        clientChoice: locationResolved.effective ?? clientLocationChoice,
        businessMode: serviceLocation.mode,
      });

    const emailServiceLocation = buildAvailabilityBookingEmailServiceLocation({
      effectiveType: locationResolved.effective,
      shopAddressLabel: serviceLocation.shopAddressLabel,
      customerStreet: sanitizedCustomer.streetAddress,
      customerUnit: sanitizedCustomer.unitApt,
      customerCity: sanitizedCustomer.city,
      customerState: sanitizedCustomer.state,
      customerZip: sanitizedCustomer.zip,
    });

    // -------------------------------------------------------------------------
    // Multi-job appointment (`jobs[]`) — one booking row, jobs as line items
    // (owner manual or public customer visit)
    // -------------------------------------------------------------------------
    if (parsedJobs) {
      const visitStart = normalizeStartTimeHHmm(body.startTime.trim());
      const visitDuration = sumJobDurationMinutes(parsedJobs);
      if (
        !visitStart ||
        !appointmentFitsSameDay(body.startTime.trim(), visitDuration)
      ) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error:
              'Appointment must fit on the same calendar day. Shorten durations or choose an earlier start time.',
          },
          400
        );
      }

      const visitGross = sumJobGrossCents(parsedJobs);
      const jobDetails = toBookingJobDetails(parsedJobs);
      const moneyFields = appointmentMoneyFieldsFromJobs(parsedJobs);
      // Guard: denormalized columns must equal job_details gross.
      if (moneyFields.visitGrossCents !== visitGross) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'Something went wrong. Please try again.',
          },
          500
        );
      }
      const serviceNameSummary = appointmentServiceNameSummary(parsedJobs);
      const singleCatalogServiceId =
        parsedJobs.length === 1 ? (parsedJobs[0].serviceId ?? null) : null;

      // Sale applies once to the appointment subtotal (all jobs), unless the
      // owner opted out via applySale: false (web Review checkbox).
      // Public: always apply qualifying sale. Promo is payment-only, so a
      // request cannot use one.
      const ownerWantsSale = !ownerManualBooking || body.applySale !== false;
      const enteredPromoCode =
        ownerManualBooking || appointmentRequest
          ? ''
          : normalizeEnteredPromoCode(
              typeof body.promoCode === 'string' ? body.promoCode : ''
            );
      let discountSnapshot: BookingDiscountSnapshot | null = null;
      if (ownerWantsSale) {
        const discountResolved = await resolveBookingDiscountSnapshot(
          supabase,
          {
            businessId,
            ownerHasPro,
            serviceDateYmd: body.scheduledDate,
            subtotalCents: visitGross,
            promoCode: enteredPromoCode || null,
            customerPhone: sanitizedCustomer.phone,
            customerEmail: sanitizedCustomer.email,
            allowPromoCode: !ownerManualBooking && !appointmentRequest,
          }
        );
        if (!discountResolved.ok) {
          return publicBookingJson(
            requestId,
            {
              success: false,
              error: promoDiscountResolveErrorMessage(discountResolved.error),
              errorCode: discountResolved.error,
            },
            400
          );
        }
        discountSnapshot = discountResolved.snapshot;
      }

      // Vehicle columns: copy only when there is exactly one job with a vehicle.
      const singleVehicle =
        parsedJobs.length === 1 &&
        (parsedJobs[0].vehicle.year ||
          parsedJobs[0].vehicle.make ||
          parsedJobs[0].vehicle.model)
          ? parsedJobs[0].vehicle
          : null;
      const customerForInsert = {
        ...sanitizedCustomer,
        vehicleYear: singleVehicle?.year ?? '',
        vehicleMake: singleVehicle?.make ?? '',
        vehicleModel: singleVehicle?.model ?? '',
      };

      const referralSource = ownerManualBooking
        ? null
        : (websiteReferral ??
          bookingReferralSourceForBusiness(request, businessSlug));

      const visitTotalAfterDiscount = discountSnapshot
        ? Math.max(0, visitGross - discountSnapshot.discountCents)
        : visitGross;
      const visitTax = publicBookingStoredTax({
        membershipCovered: paymentMethodForInsert === 'membership',
        paySettings,
        priceAfterDiscountCents: visitTotalAfterDiscount,
      });
      const ownerDepositPrepared = await prepareOwnerCreateDeposit(supabase, {
        ownerManualBooking,
        requireDeposit: body.requireDeposit === true,
        membershipCovered: paymentMethodForInsert === 'membership',
        businessId,
        paymentsEnabled: paySettings?.payments_enabled === true,
        depositsEnabled: paySettings?.deposits_enabled === true,
        depositType: ownerDepositType,
        depositValue: ownerDepositValue,
        totalCents: visitTax.totalCents,
      });
      if (!ownerDepositPrepared.ok) {
        return publicBookingJson(
          requestId,
          { success: false, error: ownerDepositPrepared.error },
          400
        );
      }
      const ownerDeposit = ownerDepositPrepared.deposit;

      let result: { id: string; customerId: string; visitId: string };
      try {
        result = await createBooking(supabase, {
          businessId,
          businessSlug,
          bookingSource: ownerManualBooking ? 'owner' : 'public',
          referralSource,
          websiteEmbedMode,
          serviceId: singleCatalogServiceId,
          serviceName: serviceNameSummary,
          servicePriceCents: moneyFields.servicePriceCents,
          // Flatten add-ons onto the booking row so Complete-sheet math
          // (service_price_cents + addon_details) matches job_details.
          selectedAddOns: moneyFields.selectedAddOns,
          durationMinutes: visitDuration,
          scheduledDate: body.scheduledDate,
          startTime: visitStart,
          customer: customerForInsert,
          serviceLocationType: persistedServiceLocationType,
          discountSnapshot,
          jobDetails,
          visitJobCount: parsedJobs.length,
          ...(typeof publicSmsOptIn === 'boolean'
            ? { smsOptIn: publicSmsOptIn }
            : {}),
          createdByUserId,
          isTest: isOwnerTestBooking,
          ...(appointmentRequest ? { status: 'requested' as const } : {}),
        });
      } catch (createErr) {
        logBookingTransaction(requestId, 'error', 'appointment_create_failed', {
          err:
            createErr instanceof Error
              ? createErr.message.slice(0, 80)
              : String(createErr).slice(0, 80),
        });
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'Something went wrong. Please try again.',
          },
          500
        );
      }

      try {
        await insertBookingPaymentsRowForNoCheckoutPublicBooking(supabase, {
          bookingId: result.id,
          businessId,
          totalAmountCents: visitTax.totalCents,
          taxRateBps: visitTax.rateBps,
          taxCents: visitTax.taxCents,
          currency: paySettings?.currency?.trim() || 'usd',
          paymentsEnabled: paySettings?.payments_enabled === true,
          checkoutMode: paySettings?.checkout_mode ?? null,
          clientPaymentMethod: paymentMethodForInsert,
          ownerDeposit: ownerDepositInsert(ownerDeposit),
        });
      } catch (payErr) {
        logBookingTransaction(requestId, 'error', 'payments_failed', {
          bookingId: result.id,
          ...supabaseErrorForLogs(
            payErr && typeof payErr === 'object'
              ? (payErr as { code?: string; message?: string })
              : null
          ),
          err:
            payErr instanceof Error ? payErr.message.slice(0, 80) : 'unknown',
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('bookings').delete().eq('id', result.id);
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: 'Something went wrong. Please try again.',
          },
          500
        );
      }

      const jobCount = parsedJobs.length;
      const emailJobs: AvailabilityBookingEmailJob[] = parsedJobs.map(job => ({
        serviceName: job.serviceName,
        servicePriceOptionLabel:
          job.servicePriceOptionLabel?.trim() || undefined,
        servicePriceCents: job.servicePriceCents,
        selectedAddOns: job.selectedAddOns,
        durationMinutes: job.durationMinutes,
        customerVehicleYear: job.vehicle.year || undefined,
        customerVehicleMake: job.vehicle.make || undefined,
        customerVehicleModel: job.vehicle.model || undefined,
        customerPetName: job.pet?.name || undefined,
        customerPetSpecies: job.pet?.species || undefined,
        customerPetBreed: job.pet?.breed || undefined,
        customerPetSize: job.pet?.size || undefined,
        totalPriceCents: jobGrossCents(job),
      }));

      const hasPriceLineItems = visitGross > 0;
      const paymentSummary = ownerDeposit
        ? ownerDepositPaymentSummary({
            depositCents: ownerDeposit.depositCents,
            totalCents: visitTax.totalCents,
            currency: paySettings?.currency?.trim() || 'usd',
          })
        : buildPublicBookingNoCheckoutPaymentSummary({
            paymentsEnabled: paySettings?.payments_enabled === true,
            checkoutMode: paySettings?.checkout_mode,
            clientPaymentMethod,
            currency: paySettings?.currency?.trim() || 'usd',
            totalPriceCents:
              visitTax.taxCents > 0 ? visitTax.totalCents : visitGross,
            hasPriceLineItems,
          });

      const serviceSummaryLine =
        jobCount > 1 ? `${jobCount} jobs` : serviceNameSummary;

      const availabilityEmailPayload: AvailabilityBookingNotificationPayload = {
        customerName: sanitizedCustomer.fullName.trim(),
        customerEmail: sanitizedCustomer.email,
        customerPhone: sanitizedCustomer.phone?.trim(),
        serviceName: serviceSummaryLine,
        scheduledDate: body.scheduledDate,
        startTime: visitStart,
        durationMinutes: visitDuration,
        totalPriceCents: visitGross,
        ...(discountSnapshot
          ? {
              discount: {
                label: discountSnapshot.discountLabel,
                discountCents: discountSnapshot.discountCents,
                estimatedTotalCents:
                  discountSnapshot.subtotalCents -
                  discountSnapshot.discountCents,
              },
            }
          : {}),
        ...(salesTaxEmailLine(visitTax.rateBps, visitTax.taxCents)
          ? {
              salesTax: salesTaxEmailLine(visitTax.rateBps, visitTax.taxCents),
            }
          : {}),
        jobs: emailJobs,
        paymentSummary,
        serviceLocation: emailServiceLocation,
        customerNotes: sanitizedCustomer.notes?.trim() || undefined,
        createdByOwner: ownerManualBooking || undefined,
        ...(appointmentRequest ? { appointmentRequest: true } : {}),
        ...(ownerDeposit
          ? {
              depositRequired: true,
              depositAmountCents: ownerDeposit.depositCents,
            }
          : {}),
      };
      const hubUrl = await resolveAppointmentHubUrl(supabase, {
        visitId: result.visitId,
        businessId,
      });
      if (hubUrl) availabilityEmailPayload.hubUrl = hubUrl;

      await notifyOwnerForAvailabilityBookingCreated(supabase, {
        correlationId: requestId,
        profileId,
        bookingId: result.id,
        customerName: sanitizedCustomer?.fullName?.trim() ?? 'A customer',
        serviceSummaryLine,
        scheduledDate: body.scheduledDate,
        emailPayload: availabilityEmailPayload,
        jobCount,
      });

      let customerConfirmationOutcome: 'sent' | 'failed' | 'skipped' =
        'skipped';
      let customerSmsOutcome: 'sent' | 'failed' | 'skipped' | 'no_phone' =
        'skipped';
      const allowCustomerSms =
        typeof publicSmsOptIn === 'boolean'
          ? publicSmsOptIn
          : await loadCustomerSmsOptIn(supabase, result.customerId);
      if (appointmentRequest) {
        const received = await notifyCustomerAppointmentRequestReceived({
          admin: supabase,
          businessId,
          bookingId: result.id,
          customerId: result.customerId,
          businessName: businessDisplayName,
          customerName: sanitizedCustomer.fullName,
          customerEmail: sanitizedCustomer.email,
          customerPhone: sanitizedCustomer.phone,
          serviceName: serviceSummaryLine,
          scheduledDate: body.scheduledDate,
          startTime: visitStart,
          smsOptIn: allowCustomerSms,
          correlationId: requestId,
        });
        customerConfirmationOutcome = received.email;
        customerSmsOutcome = received.sms;
      } else if (sanitizedCustomer.email) {
        try {
          await sendAvailabilityBookingCustomerConfirmationEmail(
            sanitizedCustomer.email,
            businessDisplayName,
            availabilityEmailPayload
          );
          customerConfirmationOutcome = 'sent';
        } catch (emailErr) {
          customerConfirmationOutcome = 'failed';
          logBookingTransaction(requestId, 'warn', 'customer_mail', {
            err:
              emailErr instanceof Error
                ? emailErr.message.slice(0, 72)
                : String(emailErr).slice(0, 72),
          });
        }
      }

      // SMS: short confirmation ping. Email (above) carries full details.
      // Both channels when both contacts exist — complementary, not exclusive.
      if (!appointmentRequest && sanitizedCustomer.phone && allowCustomerSms) {
        const smsResult = await sendAndRecordSms({
          admin: supabase,
          businessId,
          bookingId: result.id,
          customerId: result.customerId,
          type: ownerDeposit
            ? 'booking_deposit_required'
            : 'booking_confirmation',
          to: sanitizedCustomer.phone,
          message: ownerDeposit
            ? buildBookingDepositRequiredSms({
                businessName: businessDisplayName,
                scheduledDate: body.scheduledDate,
                startTime: body.startTime.trim(),
                depositCents: ownerDeposit.depositCents,
                hubUrl,
              })
            : buildBookingConfirmedSms({
                businessName: businessDisplayName,
                scheduledDate: body.scheduledDate,
                startTime: body.startTime.trim(),
                hubUrl,
              }),
          dedupeKey: ownerDeposit
            ? `${result.id}:booking_deposit_required`
            : `${result.id}:booking_confirmation`,
          correlationId: requestId,
        });
        customerSmsOutcome = smsResult.sent ? 'sent' : 'failed';
      } else if (!appointmentRequest && !sanitizedCustomer.phone) {
        customerSmsOutcome = 'no_phone';
      } else if (!appointmentRequest) {
        customerSmsOutcome = 'skipped';
      }

      const membershipId =
        ownerManualBooking && typeof body.membershipId === 'string'
          ? body.membershipId.trim()
          : '';
      if (membershipId) {
        const linked = await linkMembershipPeriodVisit(supabase, {
          businessId,
          membershipId,
          bookingId: result.id,
          customerId: result.customerId,
          requestId,
        });
        if (!linked.ok) {
          logBookingTransaction(requestId, 'warn', 'membership_visit_link', {
            bookingId: result.id,
            err: linked.error.slice(0, 80),
          });
        }
      }

      logBookingTransaction(requestId, 'info', 'created', {
        bookingId: result.id,
        visitId: result.visitId,
        jobs: jobCount,
        owner: ownerManualBooking ? 1 : 0,
        auth: ownerAuthMethod,
        email: customerConfirmationOutcome,
        sms: customerSmsOutcome,
        membership: membershipId ? 1 : 0,
      });
      return publicBookingJson(
        requestId,
        {
          success: true,
          data: {
            id: result.id,
            visitId: result.visitId,
            jobCount,
            hubUrl,
          },
        },
        201,
        isOwnerTestBooking
      );
    }

    // -------------------------------------------------------------------------
    // Legacy single-job body (public + owner)
    // -------------------------------------------------------------------------
    const optionLabel = body.servicePriceOptionLabel?.trim();
    const storedServiceName = optionLabel
      ? `${body.serviceName!.trim()} — ${optionLabel}`
      : body.serviceName!.trim();

    const selectedAddOnsForEmail = (body.selectedAddOns ?? []).map(addOn => ({
      ...addOn,
      priceCents: coerceBookingCents(addOn.priceCents),
    }));
    const basePriceForEmail = coerceBookingCents(body.servicePriceCents);
    const addOnTotalForEmail = selectedAddOnsForEmail.reduce(
      (sum, addOn) => sum + addOn.priceCents,
      0
    );
    const totalPriceCentsForEmail = basePriceForEmail + addOnTotalForEmail;

    // Owner manual booking: sale auto-apply only (unless applySale: false).
    // Ignore client promo + discount preview fields — server recomputes.
    // A request has no payment step, so a promo code is ignored.
    const enteredPromoCode =
      ownerManualBooking || appointmentRequest
        ? ''
        : normalizeEnteredPromoCode(
            typeof body.promoCode === 'string' ? body.promoCode : ''
          );
    const ownerWantsSale = !ownerManualBooking || body.applySale !== false;
    let discountSnapshot: BookingDiscountSnapshot | null = null;
    if (ownerWantsSale) {
      const discountResolved = await resolveBookingDiscountSnapshot(supabase, {
        businessId,
        ownerHasPro,
        serviceDateYmd: body.scheduledDate,
        subtotalCents: totalPriceCentsForEmail,
        promoCode: enteredPromoCode || null,
        customerPhone: sanitizedCustomer.phone,
        customerEmail: sanitizedCustomer.email,
        allowPromoCode: !ownerManualBooking && !appointmentRequest,
      });
      if (!discountResolved.ok) {
        return publicBookingJson(
          requestId,
          {
            success: false,
            error: promoDiscountResolveErrorMessage(discountResolved.error),
            errorCode: discountResolved.error,
          },
          400
        );
      }
      discountSnapshot = discountResolved.snapshot;
    }

    // Owner-created bookings never belong to a customer acquisition channel.
    const referralSource = ownerManualBooking
      ? null
      : (websiteReferral ??
        bookingReferralSourceForBusiness(request, businessSlug));

    const totalAfterDiscount = discountSnapshot
      ? Math.max(0, totalPriceCentsForEmail - discountSnapshot.discountCents)
      : totalPriceCentsForEmail;
    const bookingTax = publicBookingStoredTax({
      membershipCovered: paymentMethodForInsert === 'membership',
      paySettings,
      priceAfterDiscountCents: totalAfterDiscount,
    });
    const ownerDepositPrepared = await prepareOwnerCreateDeposit(supabase, {
      ownerManualBooking,
      requireDeposit: body.requireDeposit === true,
      membershipCovered: paymentMethodForInsert === 'membership',
      businessId,
      paymentsEnabled: paySettings?.payments_enabled === true,
      depositsEnabled: paySettings?.deposits_enabled === true,
      depositType: ownerDepositType,
      depositValue: ownerDepositValue,
      totalCents: bookingTax.totalCents,
    });
    if (!ownerDepositPrepared.ok) {
      return publicBookingJson(
        requestId,
        { success: false, error: ownerDepositPrepared.error },
        400
      );
    }
    const ownerDeposit = ownerDepositPrepared.deposit;

    const result = await createBooking(supabase, {
      businessId,
      businessSlug,
      bookingSource: ownerManualBooking ? 'owner' : 'public',
      referralSource,
      websiteEmbedMode,
      serviceId: body.serviceId,
      serviceName: storedServiceName,
      servicePriceCents: basePriceForEmail,
      selectedAddOns: selectedAddOnsForEmail,
      durationMinutes: body.durationMinutes!,
      scheduledDate: body.scheduledDate,
      startTime: body.startTime.trim(),
      customer: sanitizedCustomer,
      serviceLocationType: persistedServiceLocationType,
      discountSnapshot,
      ...(typeof publicSmsOptIn === 'boolean'
        ? { smsOptIn: publicSmsOptIn }
        : {}),
      createdByUserId,
      isTest: isOwnerTestBooking,
      ...(appointmentRequest ? { status: 'requested' as const } : {}),
    });

    try {
      await insertBookingPaymentsRowForNoCheckoutPublicBooking(supabase, {
        bookingId: result.id,
        businessId,
        totalAmountCents: bookingTax.totalCents,
        taxRateBps: bookingTax.rateBps,
        taxCents: bookingTax.taxCents,
        currency: paySettings?.currency?.trim() || 'usd',
        paymentsEnabled: paySettings?.payments_enabled === true,
        checkoutMode: paySettings?.checkout_mode ?? null,
        clientPaymentMethod: paymentMethodForInsert,
        ownerDeposit: ownerDepositInsert(ownerDeposit),
      });
    } catch (payErr) {
      logBookingTransaction(requestId, 'error', 'payments_failed', {
        bookingId: result.id,
        ...supabaseErrorForLogs(
          payErr && typeof payErr === 'object'
            ? (payErr as { code?: string; message?: string })
            : null
        ),
        err: payErr instanceof Error ? payErr.message.slice(0, 80) : 'unknown',
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('bookings').delete().eq('id', result.id);
      return publicBookingJson(
        requestId,
        {
          success: false,
          error: 'Something went wrong. Please try again.',
        },
        500
      );
    }

    const hasPriceLineItems =
      basePriceForEmail > 0 || selectedAddOnsForEmail.length > 0;

    const paymentSummary = ownerDeposit
      ? ownerDepositPaymentSummary({
          depositCents: ownerDeposit.depositCents,
          totalCents: bookingTax.totalCents,
          currency: paySettings?.currency?.trim() || 'usd',
        })
      : buildPublicBookingNoCheckoutPaymentSummary({
          paymentsEnabled: paySettings?.payments_enabled === true,
          checkoutMode: paySettings?.checkout_mode,
          clientPaymentMethod,
          currency: paySettings?.currency?.trim() || 'usd',
          totalPriceCents:
            bookingTax.taxCents > 0
              ? bookingTax.totalCents
              : totalPriceCentsForEmail,
          hasPriceLineItems,
        });

    const availabilityEmailPayload: AvailabilityBookingNotificationPayload = {
      customerName: sanitizedCustomer.fullName.trim(),
      customerEmail: sanitizedCustomer.email,
      customerPhone: sanitizedCustomer.phone?.trim(),
      customerVehicleYear: sanitizedCustomer.vehicleYear?.trim(),
      customerVehicleMake: sanitizedCustomer.vehicleMake?.trim(),
      customerVehicleModel: sanitizedCustomer.vehicleModel?.trim(),
      customerPetName: sanitizedCustomer.petName?.trim(),
      customerPetSpecies: sanitizedCustomer.petSpecies?.trim(),
      customerPetBreed: sanitizedCustomer.petBreed?.trim(),
      customerPetSize: sanitizedCustomer.petSize?.trim(),
      serviceName: body.serviceName!.trim(),
      servicePriceOptionLabel: optionLabel || undefined,
      scheduledDate: body.scheduledDate,
      startTime: body.startTime.trim(),
      durationMinutes: body.durationMinutes!,
      servicePriceCents: basePriceForEmail || undefined,
      selectedAddOns: selectedAddOnsForEmail,
      totalPriceCents: totalPriceCentsForEmail,
      ...(discountSnapshot
        ? {
            discount: {
              label: discountSnapshot.discountLabel,
              discountCents: discountSnapshot.discountCents,
              estimatedTotalCents:
                discountSnapshot.subtotalCents - discountSnapshot.discountCents,
            },
          }
        : {}),
      ...(salesTaxEmailLine(bookingTax.rateBps, bookingTax.taxCents)
        ? {
            salesTax: salesTaxEmailLine(
              bookingTax.rateBps,
              bookingTax.taxCents
            ),
          }
        : {}),
      paymentSummary,
      serviceLocation: emailServiceLocation,
      customerNotes: sanitizedCustomer.notes?.trim() || undefined,
      createdByOwner: ownerManualBooking || undefined,
      ...(appointmentRequest ? { appointmentRequest: true } : {}),
      ...(ownerDeposit
        ? {
            depositRequired: true,
            depositAmountCents: ownerDeposit.depositCents,
          }
        : {}),
    };
    const hubUrl = await resolveAppointmentHubUrl(supabase, {
      visitId: result.visitId,
      businessId,
    });
    if (hubUrl) availabilityEmailPayload.hubUrl = hubUrl;

    await notifyOwnerForAvailabilityBookingCreated(supabase, {
      correlationId: requestId,
      profileId,
      bookingId: result.id,
      customerName: sanitizedCustomer?.fullName?.trim() ?? 'A customer',
      serviceSummaryLine: storedServiceName,
      scheduledDate: body.scheduledDate,
      emailPayload: availabilityEmailPayload,
      jobCount: 1,
    });

    let customerConfirmationOutcome: 'sent' | 'failed' | 'skipped' = 'skipped';
    let customerSmsOutcome: 'sent' | 'failed' | 'skipped' | 'no_phone' =
      'skipped';
    const allowCustomerSms =
      typeof publicSmsOptIn === 'boolean'
        ? publicSmsOptIn
        : await loadCustomerSmsOptIn(supabase, result.customerId);
    if (appointmentRequest) {
      const received = await notifyCustomerAppointmentRequestReceived({
        admin: supabase,
        businessId,
        bookingId: result.id,
        customerId: result.customerId,
        businessName: businessDisplayName,
        customerName: sanitizedCustomer.fullName,
        customerEmail: sanitizedCustomer.email,
        customerPhone: sanitizedCustomer.phone,
        serviceName: storedServiceName,
        scheduledDate: body.scheduledDate,
        startTime: body.startTime.trim(),
        smsOptIn: allowCustomerSms,
        correlationId: requestId,
      });
      customerConfirmationOutcome = received.email;
      customerSmsOutcome = received.sms;
    } else if (sanitizedCustomer.email) {
      try {
        await sendAvailabilityBookingCustomerConfirmationEmail(
          sanitizedCustomer.email,
          businessDisplayName,
          availabilityEmailPayload
        );
        customerConfirmationOutcome = 'sent';
      } catch (emailErr) {
        customerConfirmationOutcome = 'failed';
        logBookingTransaction(requestId, 'warn', 'customer_mail', {
          err:
            emailErr instanceof Error
              ? emailErr.message.slice(0, 72)
              : String(emailErr).slice(0, 72),
        });
      }
    }

    // SMS: short confirmation ping. Email (above) carries full details.
    // Both channels when both contacts exist — complementary, not exclusive.
    if (!appointmentRequest && sanitizedCustomer.phone && allowCustomerSms) {
      const smsResult = await sendAndRecordSms({
        admin: supabase,
        businessId,
        bookingId: result.id,
        customerId: result.customerId,
        type: ownerDeposit
          ? 'booking_deposit_required'
          : 'booking_confirmation',
        to: sanitizedCustomer.phone,
        message: ownerDeposit
          ? buildBookingDepositRequiredSms({
              businessName: businessDisplayName,
              scheduledDate: body.scheduledDate,
              startTime: body.startTime.trim(),
              depositCents: ownerDeposit.depositCents,
              hubUrl,
            })
          : buildBookingConfirmedSms({
              businessName: businessDisplayName,
              scheduledDate: body.scheduledDate,
              startTime: body.startTime.trim(),
              hubUrl,
            }),
        dedupeKey: ownerDeposit
          ? `${result.id}:booking_deposit_required`
          : `${result.id}:booking_confirmation`,
        correlationId: requestId,
      });
      customerSmsOutcome = smsResult.sent ? 'sent' : 'failed';
    } else if (!appointmentRequest && !sanitizedCustomer.phone) {
      customerSmsOutcome = 'no_phone';
    } else if (!appointmentRequest) {
      customerSmsOutcome = 'skipped';
    }

    logBookingTransaction(requestId, 'info', 'created', {
      bookingId: result.id,
      visitId: result.visitId,
      owner: ownerManualBooking ? 1 : 0,
      auth: ownerAuthMethod,
      email: customerConfirmationOutcome,
      sms: customerSmsOutcome,
      ref: referralSource ?? 'direct',
    });
    return publicBookingJson(
      requestId,
      {
        success: true,
        data: {
          id: result.id,
          visitId: result.visitId,
          jobCount: 1,
          hubUrl,
        },
      },
      201,
      isOwnerTestBooking
    );
  } catch (err) {
    logBookingTransaction(requestId, 'error', 'unhandled', {
      err:
        err instanceof Error
          ? err.message.slice(0, 120)
          : String(err).slice(0, 120),
    });
    return publicBookingJson(
      requestId,
      {
        success: false,
        error: 'Something went wrong. Please try again.',
      },
      500
    );
  }
}
