import { vehicleAssetFingerprint } from '@/features/customer-management/utils/customerAssetTypes';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  OwnerSubscriber,
  OwnerSubscriberVehicle,
} from '../types/ownerSubscriptionPlan';
import {
  customerMembershipsOf,
  membershipInvoicesOf,
} from './membershipTablesQuery';

function formatAddress(parts: {
  street?: string | null;
  unit?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): string | null {
  const street = [parts.street, parts.unit]
    .map(part => part?.trim() ?? '')
    .filter(Boolean)
    .join(', ');
  const cityLine = [parts.city, parts.state]
    .map(part => part?.trim() ?? '')
    .filter(Boolean)
    .join(', ');
  const locality = [cityLine, parts.zip?.trim() ?? '']
    .filter(Boolean)
    .join(' ');
  const line = [street, locality].filter(Boolean).join(', ');
  return line || null;
}

function vehicleFromParts(
  year?: string | null,
  make?: string | null,
  model?: string | null
): OwnerSubscriberVehicle | null {
  const next = {
    year: year?.trim() ?? '',
    make: make?.trim() ?? '',
    model: model?.trim() ?? '',
  };
  if (!next.year && !next.make && !next.model) return null;
  return next;
}

/**
 * Fill address, vehicles, and paid-invoice total for the plan subscriber panel.
 * Address prefers the membership visit, then the customer profile.
 * The vehicle is the one captured when the subscription was created.
 */
export async function enrichOwnerPlanSubscribers(
  supabase: SupabaseClient<Database>,
  businessId: string,
  subscribers: OwnerSubscriber[]
): Promise<OwnerSubscriber[]> {
  if (subscribers.length === 0) return subscribers;

  const ids = subscribers.map(subscriber => subscriber.id);
  const customerIds = [
    ...new Set(
      subscribers
        .map(subscriber => subscriber.customerId?.trim() ?? '')
        .filter(Boolean)
    ),
  ];

  const { data: membershipRows } = await customerMembershipsOf(supabase)
    .select('id, initial_booking_id, customer_id')
    .eq('business_id', businessId)
    .in('id', ids);

  const bookingIdByMembership = new Map<string, string>();
  for (const row of membershipRows ?? []) {
    const bookingId = String(row.initial_booking_id ?? '').trim();
    if (bookingId) bookingIdByMembership.set(String(row.id), bookingId);
  }

  const bookingIds = [...bookingIdByMembership.values()];
  const bookingById = new Map<
    string,
    {
      street?: string | null;
      unit?: string | null;
      city?: string | null;
      state?: string | null;
      zip?: string | null;
      year?: string | null;
      make?: string | null;
      model?: string | null;
    }
  >();

  if (bookingIds.length > 0) {
    // Bookings are queried loosely; those columns are not on the hand-maintained Database type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: bookings } = await (supabase as any)
      .from('bookings')
      .select(
        'id, customer_street_address, customer_unit_apt, customer_city, customer_state, customer_zip, customer_vehicle_year, customer_vehicle_make, customer_vehicle_model'
      )
      .eq('business_id', businessId)
      .in('id', bookingIds);
    for (const row of bookings ?? []) {
      bookingById.set(String(row.id), {
        street: row.customer_street_address,
        unit: row.customer_unit_apt,
        city: row.customer_city,
        state: row.customer_state,
        zip: row.customer_zip,
        year: row.customer_vehicle_year,
        make: row.customer_vehicle_make,
        model: row.customer_vehicle_model,
      });
    }
  }

  const customerById = new Map<
    string,
    {
      street?: string | null;
      unit?: string | null;
      city?: string | null;
      state?: string | null;
      zip?: string | null;
    }
  >();
  if (customerIds.length > 0) {
    // Customer tables resolve to `never` on the hand-maintained Database type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const { data: customers } = await db
      .from('customers')
      .select('id, street_address, unit, city, state, zip')
      .eq('business_id', businessId)
      .in('id', customerIds);
    for (const row of customers ?? []) {
      customerById.set(String(row.id), {
        street: row.street_address,
        unit: row.unit,
        city: row.city,
        state: row.state,
        zip: row.zip,
      });
    }
  }

  const spendByMembership = new Map<string, number>();
  const { data: invoices, error: invoiceError } = await membershipInvoicesOf(
    supabase
  )
    .select('membership_id, status, amount_paid_cents')
    .eq('business_id', businessId)
    .in('membership_id', ids);

  if (!invoiceError) {
    for (const row of invoices ?? []) {
      const membershipId = String(row.membership_id ?? '').trim();
      if (!membershipId || String(row.status ?? '') !== 'paid') continue;
      const paid = Math.max(0, Math.round(Number(row.amount_paid_cents ?? 0)));
      spendByMembership.set(
        membershipId,
        (spendByMembership.get(membershipId) ?? 0) + paid
      );
    }
  }

  return subscribers.map(subscriber => {
    const booking = bookingById.get(
      bookingIdByMembership.get(subscriber.id) ?? ''
    );
    const customer = subscriber.customerId
      ? customerById.get(subscriber.customerId)
      : undefined;
    const address =
      formatAddress({
        street: booking?.street,
        unit: booking?.unit,
        city: booking?.city,
        state: booking?.state,
        zip: booking?.zip,
      }) ??
      formatAddress({
        street: customer?.street,
        unit: customer?.unit,
        city: customer?.city,
        state: customer?.state,
        zip: customer?.zip,
      });

    const vehicles: OwnerSubscriberVehicle[] = [];
    const seen = new Set<string>();
    const addVehicle = (vehicle: OwnerSubscriberVehicle | null) => {
      if (!vehicle) return;
      const key = vehicleAssetFingerprint(
        vehicle.year,
        vehicle.make,
        vehicle.model
      );
      if (!key.replace(/\|/g, '') || seen.has(key)) return;
      seen.add(key);
      vehicles.push(vehicle);
    };

    addVehicle(vehicleFromParts(booking?.year, booking?.make, booking?.model));

    return {
      ...subscriber,
      address,
      vehicles,
      totalSpendCents: invoiceError
        ? null
        : (spendByMembership.get(subscriber.id) ?? 0),
    };
  });
}
