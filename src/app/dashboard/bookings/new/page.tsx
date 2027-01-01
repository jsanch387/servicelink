import { isVehicleRelatedBusinessType } from '@/constants/businessTypes';
import { ROUTES } from '@/constants/routes';
import { CreateAppointmentWizard } from '@/features/availability/booking/create-appointment';
import { FREE_BOOKINGS_LIMIT, isProAccess } from '@/features/pricing';
import type { CustomerBookingPrefill } from '@/features/availability/booking/create-appointment/types/customerBookingPrefill';
import type { MembershipVisitPrefill } from '@/features/availability/booking/create-appointment/types/membershipVisitPrefill';
import {
  CUSTOMER_ASSET_TYPE_VEHICLE,
  parseVehicleAssetAttributes,
} from '@/features/customer-management/utils/customerAssetTypes';
import { loadPublicBookingServiceLocation } from '@/features/business-profile/server/loadPrimaryServiceArea';
import { loadOwnerBookingSale } from '@/features/marketing/server/loadOwnerBookingSale';
import { getOnboardingState } from '@/features/onboarding/utils/onboardingHelpers';
import { ownerCreateDepositLockReason } from '@/features/availability/booking/utils/ownerCreateDepositAvailability';
import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import { isStripeConnectReady } from '@/features/payments/utils/isStripeConnectReady';
import { loadQuoteServiceCatalog } from '@/features/quotes/server/loadQuoteServiceCatalog';
import { getServiceCategories } from '@/features/services/categories/api/getServiceCategories';
import { requireDashboardPageAccess } from '@/features/team/server/requireDashboardPageAccess';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '@/features/subscriptions/constants/membershipVisitDuration';
import { normalizeUsPhoneDigits } from '@/lib/formatUsPhone';
import {
  customerMembershipsOf,
  membershipPlansOf,
} from '@/features/subscriptions/server/membershipTablesQuery';
import {
  isUsableMembershipAddress,
  isUsableMembershipVehicle,
  resolveMembershipCustomerServiceSnapshot,
} from '@/features/subscriptions/server/resolveMembershipCustomerServiceSnapshot';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { createSupabaseServerClient } from '@/libs/supabase/server';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

async function loadMembershipVisitPrefill(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  businessId: string,
  searchParams: {
    membershipId?: string | string[];
    name?: string | string[];
    email?: string | string[];
    phone?: string | string[];
    notes?: string | string[];
    planName?: string | string[];
    durationMinutes?: string | string[];
  }
): Promise<MembershipVisitPrefill | null> {
  const membershipId = firstParam(searchParams.membershipId)?.trim() || '';
  if (!membershipId || !UUID_RE.test(membershipId)) return null;

  const { data: membership } = await customerMembershipsOf(supabase)
    .select(
      'id, business_id, plan_id, customer_id, customer_name, customer_email, customer_phone, notes'
    )
    .eq('id', membershipId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (!membership) return null;

  let planName =
    firstParam(searchParams.planName)?.trim() || 'Membership visit';
  let visitDurationMinutes = MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT;
  const planId = (membership.plan_id as string | null)?.trim();
  if (planId) {
    const { data: plan } = await membershipPlansOf(supabase)
      .select('name, visit_duration_minutes')
      .eq('id', planId)
      .maybeSingle();
    if (plan?.name?.trim()) planName = plan.name.trim();
    const minutes = Number(
      (plan as { visit_duration_minutes?: number | null } | null)
        ?.visit_duration_minutes
    );
    if (Number.isInteger(minutes) && minutes >= 30) {
      visitDurationMinutes = minutes;
    }
  }

  const durationFromQuery = Number(firstParam(searchParams.durationMinutes));
  if (
    Number.isInteger(durationFromQuery) &&
    durationFromQuery >= 30 &&
    durationFromQuery <= 630
  ) {
    visitDurationMinutes = durationFromQuery;
  }

  const nameFromQuery = firstParam(searchParams.name)?.trim();
  const emailFromQuery = firstParam(searchParams.email)?.trim();
  const phoneFromQuery = firstParam(searchParams.phone)?.trim();
  const notesFromQuery = firstParam(searchParams.notes)?.trim();

  const customerName =
    nameFromQuery ||
    (membership.customer_name as string | null)?.trim() ||
    'Customer';
  const email =
    emailFromQuery ||
    (membership.customer_email as string | null)?.trim() ||
    '';
  const phoneRaw =
    phoneFromQuery ||
    (membership.customer_phone as string | null)?.trim() ||
    '';
  const phone = phoneRaw ? normalizeUsPhoneDigits(phoneRaw) : '';
  const notes =
    notesFromQuery || (membership.notes as string | null)?.trim() || '';

  const snapshot = await resolveMembershipCustomerServiceSnapshot(supabase, {
    businessId,
    phone,
    email,
    customerId: (membership.customer_id as string | null)?.trim() || null,
  });

  return {
    membershipId,
    planName: planName || 'Membership visit',
    visitDurationMinutes,
    customerName,
    email,
    phone,
    notes: notes || undefined,
    address: isUsableMembershipAddress(snapshot.address)
      ? snapshot.address
      : undefined,
    vehicle: isUsableMembershipVehicle(snapshot.vehicle)
      ? snapshot.vehicle
      : undefined,
  };
}

async function loadCustomerBookingPrefill(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  businessId: string,
  businessType: string | null | undefined,
  searchParams: { customerId?: string | string[] }
): Promise<CustomerBookingPrefill | null> {
  const customerId = firstParam(searchParams.customerId)?.trim() || '';
  if (!customerId || !UUID_RE.test(customerId)) return null;

  const { data: customer } = await supabase
    .from('customers')
    .select(
      'id, full_name, phone, email, notes, street_address, unit, city, state, zip'
    )
    .eq('id', customerId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (!customer) return null;

  const row = customer as {
    full_name: string;
    phone: string | null;
    email: string | null;
    notes: string | null;
    street_address: string | null;
    unit: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
  };
  const address = {
    street: row.street_address?.trim() || '',
    unit: row.unit?.trim() || '',
    city: row.city?.trim() || '',
    state: row.state?.trim() || '',
    zip: row.zip?.trim() || '',
  };
  const phone = row.phone ? normalizeUsPhoneDigits(row.phone) : '';
  const notes = row.notes?.trim() || '';

  let vehicles: CustomerBookingPrefill['vehicles'];
  if (isVehicleRelatedBusinessType(businessType)) {
    const { data: assets } = await supabase
      .from('customer_assets')
      .select('attributes')
      .eq('customer_id', customerId)
      .eq('business_id', businessId)
      .eq('asset_type', CUSTOMER_ASSET_TYPE_VEHICLE)
      .order('updated_at', { ascending: false })
      .limit(20);
    const seen = new Set<string>();
    vehicles = [];
    const rows = (assets ?? []) as { attributes: unknown }[];
    for (const asset of rows) {
      const parsed = parseVehicleAssetAttributes(asset.attributes);
      if (!parsed) continue;
      const key = [parsed.year, parsed.make, parsed.model]
        .map(part => part.toLowerCase())
        .join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      vehicles.push(parsed);
    }
    if (vehicles.length === 0) vehicles = undefined;
  }

  return {
    customerName: row.full_name.trim() || 'Customer',
    email: row.email?.trim() || '',
    phone,
    notes: notes || undefined,
    address: isUsableMembershipAddress(address) ? address : undefined,
    vehicles,
  };
}

export default async function NewAppointmentPage({
  searchParams,
}: {
  searchParams?: Promise<{
    membershipId?: string | string[];
    name?: string | string[];
    email?: string | string[];
    phone?: string | string[];
    notes?: string | string[];
    planName?: string | string[];
    durationMinutes?: string | string[];
    customerId?: string | string[];
  }>;
}) {
  const { supabase, user, context } =
    await requireDashboardPageAccess('bookings.write');

  if (context.isOwner) {
    const stateResult = await getOnboardingState(user.id, supabase);
    if (!stateResult.success || stateResult.data?.status !== 'completed') {
      redirect(ROUTES.DASHBOARD.MAIN);
    }
  }

  const { data: businessRow, error: businessError } = await supabase
    .from('business_profiles')
    .select(
      'id, profile_id, business_name, business_slug, business_type, service_location_mode, service_area, business_zip, shop_street_address, shop_unit, shop_city, shop_state, shop_zip, free_bookings_count'
    )
    .eq('id', context.businessId)
    .maybeSingle();

  if (businessError || !businessRow) {
    redirect(ROUTES.DASHBOARD.MAIN);
  }

  const business = businessRow as {
    id: string;
    profile_id: string;
    business_name: string;
    business_slug: string | null;
    business_type?: string | null;
    service_location_mode?: string | null;
    service_area?: string | null;
    business_zip?: string | null;
    shop_street_address?: string | null;
    shop_unit?: string | null;
    shop_city?: string | null;
    shop_state?: string | null;
    shop_zip?: string | null;
    free_bookings_count?: number | null;
  };

  const admin = createSupabaseAdminClient();
  const { data: ownerProfileRow } = await admin
    .from('profiles')
    .select(
      'subscription_tier, subscription_current_period_end, subscription_status, stripe_subscription_id, stripe_customer_id'
    )
    .eq('user_id', business.profile_id)
    .maybeSingle();

  const ownerProfile = ownerProfileRow as {
    subscription_tier?: string | null;
    subscription_current_period_end?: string | null;
    subscription_status?: string | null;
    stripe_subscription_id?: string | null;
    stripe_customer_id?: string | null;
  } | null;

  const isFreeTier = !isProAccess(
    ownerProfile?.subscription_tier ?? 'free',
    ownerProfile?.subscription_current_period_end ?? null,
    ownerProfile?.subscription_status,
    ownerProfile?.stripe_subscription_id,
    ownerProfile?.stripe_customer_id
  );
  if (
    isFreeTier &&
    (business.free_bookings_count ?? 0) >= FREE_BOOKINGS_LIMIT
  ) {
    redirect(ROUTES.DASHBOARD.BOOKINGS);
  }

  const slug = business.business_slug?.trim() ?? '';
  if (!slug) {
    redirect(ROUTES.DASHBOARD.BOOKINGS);
  }

  const params = (await searchParams) ?? {};

  const [
    serviceCatalog,
    categoriesResult,
    activeSale,
    membershipVisit,
    customerPrefill,
    taxRow,
    paymentAccountRow,
  ] = await Promise.all([
    loadQuoteServiceCatalog(supabase, business.id),
    getServiceCategories(business.id),
    loadOwnerBookingSale(supabase, business.id),
    loadMembershipVisitPrefill(supabase, business.id, params),
    loadCustomerBookingPrefill(
      supabase,
      business.id,
      business.business_type,
      params
    ),
    supabase
      .from('payment_settings')
      .select(
        'tax_enabled, tax_rate_bps, deposit_type, deposit_value, payments_enabled, deposits_enabled'
      )
      .eq('business_id', business.id)
      .maybeSingle(),
    paymentAccountsOf(supabase)
      .select('onboarding_status, charges_enabled')
      .eq('business_id', business.id)
      .maybeSingle(),
  ]);
  const salesTax = taxRow.data as {
    tax_enabled?: boolean | null;
    tax_rate_bps?: number | null;
    deposit_type?: string | null;
    deposit_value?: number | null;
    payments_enabled?: boolean | null;
    deposits_enabled?: boolean | null;
  } | null;
  const depositType =
    salesTax?.deposit_type === 'fixed' || salesTax?.deposit_type === 'percent'
      ? salesTax.deposit_type
      : 'percent';
  const depositValueRaw = Number(salesTax?.deposit_value);
  const depositValue = Number.isFinite(depositValueRaw)
    ? Math.max(0, Math.round(depositValueRaw))
    : 0;
  const depositLockedReason = ownerCreateDepositLockReason({
    hasProAccess: !isFreeTier,
    paymentsEnabled: salesTax?.payments_enabled === true,
    stripeReady: isStripeConnectReady(
      paymentAccountRow.data as {
        onboarding_status?: string | null;
        charges_enabled?: boolean | null;
      } | null
    ),
    depositsEnabled: salesTax?.deposits_enabled === true,
    depositValue,
  });

  const serviceLocation = await loadPublicBookingServiceLocation(
    supabase,
    business.id,
    business
  );

  return (
    <CreateAppointmentWizard
      businessId={business.id}
      businessSlug={slug}
      businessName={business.business_name}
      businessType={business.business_type}
      serviceCatalog={serviceCatalog}
      serviceCategories={categoriesResult.data ?? []}
      serviceLocation={serviceLocation}
      activeSale={activeSale}
      membershipVisit={membershipVisit}
      customerPrefill={membershipVisit ? null : customerPrefill}
      salesTaxEnabled={salesTax?.tax_enabled === true}
      salesTaxRateBps={
        typeof salesTax?.tax_rate_bps === 'number' ? salesTax.tax_rate_bps : 0
      }
      depositType={depositType}
      depositValue={depositValue}
      depositLockedReason={depositLockedReason}
    />
  );
}
