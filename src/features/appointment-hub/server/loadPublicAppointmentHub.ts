import {
  getPublicBillPath,
  getPublicInvoiceShortPath,
} from '@/constants/routes';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AppointmentHubBookingStatus,
  AppointmentHubJobStatus,
  AppointmentHubModel,
} from '../types';
import {
  formatAppointmentHubPaymentMethod,
  formatAppointmentHubPublicLocation,
} from '../utils/formatAppointmentHubDisplay';
import { appointmentHubVehicleLines } from '../utils/groupAppointmentHubJobs';
import { isAppointmentHubCode } from '../utils/appointmentHubCode';
import { selectWithOptionalRefundColumns } from '@/features/availability/booking/server/bookingPaymentRefundColumns';
import { loadAppointmentHubReview } from './loadAppointmentHubReview';
import {
  appointmentHubJobsSubtotalCents,
  mapAppointmentHubJobs,
} from './mapAppointmentHubJobs';

type BookingRow = {
  id: string;
  business_id: string;
  customer_id: string | null;
  business_slug: string | null;
  service_name: string;
  service_price_cents: number | null;
  duration_minutes: number | null;
  scheduled_date: string;
  start_time: string;
  status: string | null;
  job_status: string | null;
  job_started_at: string | null;
  work_handoff_status: string | null;
  discount_cents: number | null;
  discount_label: string | null;
  job_details: unknown;
  service_location_type: string | null;
  customer_city: string | null;
  customer_state: string | null;
  customer_vehicle_year: string | null;
  customer_vehicle_make: string | null;
  customer_vehicle_model: string | null;
  visit_job_index: number | null;
  addon_details: { name?: string; priceCents?: number }[] | null;
};

type PaymentRow = {
  booking_id: string;
  payment_status: string | null;
  payment_method_selected: string | null;
  session_payment_method: string | null;
  total_amount_cents: number | null;
  remaining_amount_cents: number | null;
  required_online_amount_cents: number | null;
  paid_online_amount_cents: number | null;
  deposit_type: string | null;
  tax_cents: number | null;
  tip_cents: number | null;
  deposit_resolution: string | null;
  refund_status: string | null;
};

type CloseoutLineRow = {
  kind: string | null;
  label: string | null;
  amount_cents: number | null;
  sort_order: number | null;
};

function mapCloseoutLines(rows: CloseoutLineRow[]) {
  return [...rows]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .flatMap(row => {
      const label = row.label?.trim() ?? '';
      const amountCents = row.amount_cents;
      if (
        !label ||
        typeof amountCents !== 'number' ||
        !Number.isInteger(amountCents) ||
        amountCents <= 0
      ) {
        return [];
      }
      return [
        {
          kind:
            row.kind === 'discount' ? ('discount' as const) : ('fee' as const),
          label,
          amountCents,
        },
      ];
    });
}

function asBookingStatus(value: string | null): AppointmentHubBookingStatus {
  if (
    value === 'requested' ||
    value === 'confirmed' ||
    value === 'completed' ||
    value === 'cancelled' ||
    value === 'expired'
  ) {
    return value;
  }
  return 'confirmed';
}

function asJobStatus(value: string | null): AppointmentHubJobStatus {
  if (
    value === 'not_started' ||
    value === 'on_the_way' ||
    value === 'in_progress' ||
    value === 'completed'
  ) {
    return value;
  }
  return 'not_started';
}

function paymentStatusLabel(
  remainingCents: number,
  paidCents: number,
  depositCents: number,
  statuses: string[]
): { statusLabel: string; note: string | null } {
  if (depositCents > 0 && paidCents < depositCents && remainingCents > 0) {
    return {
      statusLabel: 'Deposit due',
      note: 'Pay the deposit to hold this appointment.',
    };
  }
  if (
    (statuses.includes('deposit_paid') ||
      (depositCents > 0 && paidCents >= depositCents)) &&
    remainingCents > 0
  ) {
    return {
      statusLabel: 'Deposit paid',
      note: 'Pay the remaining balance at your appointment.',
    };
  }
  if (remainingCents <= 0 && paidCents > 0) {
    return { statusLabel: 'Paid', note: null };
  }
  if (remainingCents <= 0) {
    return { statusLabel: 'No payment due', note: null };
  }
  if (paidCents > 0) {
    return {
      statusLabel: 'Balance due',
      note: 'Pay the remaining balance at your appointment.',
    };
  }
  return {
    statusLabel: 'Pay at appointment',
    note: 'Nothing has been charged yet.',
  };
}

export async function loadPublicAppointmentHub(
  admin: SupabaseClient,
  code: string
): Promise<AppointmentHubModel | null> {
  const hubCode = code.trim();
  if (!isAppointmentHubCode(hubCode)) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;

  const { data: link, error: linkError } = await db
    .from('appointment_hub_links')
    .select('visit_id')
    .eq('code', hubCode)
    .maybeSingle();

  const visitId =
    typeof link?.visit_id === 'string' ? link.visit_id.trim() : '';
  if (linkError || !visitId) return null;

  const { data: jobRows, error: jobsError } = await db
    .from('bookings')
    .select(
      'id, business_id, customer_id, business_slug, service_name, service_price_cents, duration_minutes, scheduled_date, start_time, status, job_status, job_started_at, work_handoff_status, service_location_type, customer_city, customer_state, customer_vehicle_year, customer_vehicle_make, customer_vehicle_model, visit_job_index, addon_details, discount_cents, discount_label, job_details'
    )
    .eq('visit_id', visitId)
    .order('visit_job_index', { ascending: true });

  const jobs = ((jobRows ?? []) as BookingRow[]).filter(row => row.id);
  if (jobsError || jobs.length === 0) return null;

  const primary = jobs[0];
  const bookingIds = jobs.map(job => job.id);

  const [
    { data: business },
    { data: paymentRows },
    { data: closeoutRows },
    { data: receiptRows },
    { data: invoiceRows },
  ] = await Promise.all([
    db
      .from('business_profiles')
      .select(
        'business_name, business_slug, phone_number_call, phone_number_text, shop_street_address, shop_unit, shop_city, shop_state, shop_zip'
      )
      .eq('id', primary.business_id)
      .maybeSingle(),
    selectWithOptionalRefundColumns({
      columns:
        'booking_id, payment_status, payment_method_selected, session_payment_method, total_amount_cents, remaining_amount_cents, required_online_amount_cents, paid_online_amount_cents, deposit_type, tax_cents, tip_cents',
      refundColumns: 'deposit_resolution, refund_status',
      select: columns =>
        db
          .from('booking_payments')
          .select(columns)
          .in('booking_id', bookingIds),
    }),
    db
      .from('booking_session_fee_lines')
      .select('kind, label, amount_cents, sort_order')
      .in('booking_id', bookingIds),
    db
      .from('booking_invoices')
      .select('short_code')
      .in('booking_id', bookingIds),
    db
      .from('invoices')
      .select('short_code, status')
      .in('booking_id', bookingIds)
      .in('status', ['sent', 'paid']),
  ]);

  const payments = (paymentRows ?? []) as PaymentRow[];
  const totalCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.total_amount_cents ?? 0),
    0
  );
  const remainingCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.remaining_amount_cents ?? 0),
    0
  );
  const taxCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.tax_cents ?? 0),
    0
  );
  const tipCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.tip_cents ?? 0),
    0
  );
  const methodLabel =
    formatAppointmentHubPaymentMethod(
      payments.map(row => row.session_payment_method).find(Boolean) ?? null
    ) ??
    formatAppointmentHubPaymentMethod(
      payments.map(row => row.payment_method_selected).find(Boolean) ?? null
    );
  const closeoutLines = mapCloseoutLines(
    (closeoutRows ?? []) as CloseoutLineRow[]
  );
  const paidCents = Math.max(0, totalCents - remainingCents);
  const depositCents = payments.reduce((sum, row) => {
    const required = Math.max(0, row.required_online_amount_cents ?? 0);
    const total = Math.max(0, row.total_amount_cents ?? 0);
    if (row.deposit_type || (required > 0 && required < total)) {
      return sum + required;
    }
    return sum;
  }, 0);
  const paymentCopy = paymentStatusLabel(
    remainingCents,
    paidCents,
    depositCents,
    payments.map(row => row.payment_status ?? '')
  );

  const location = formatAppointmentHubPublicLocation({
    locationType: primary.service_location_type,
    shop: {
      street: business?.shop_street_address,
      unit: business?.shop_unit,
      city: business?.shop_city,
      state: business?.shop_state,
      zip: business?.shop_zip,
    },
    customerCity: primary.customer_city,
    customerState: primary.customer_state,
  });

  const receipt = (
    (receiptRows ?? []) as {
      short_code?: string | null;
    }[]
  ).find(row => row.short_code?.trim());
  const receiptCode = receipt?.short_code?.trim() || '';

  const unpaidInvoice = (
    (invoiceRows ?? []) as {
      short_code?: string | null;
      status?: string | null;
    }[]
  ).find(row => row.status === 'sent' && row.short_code?.trim());

  const durationMinutes = jobs.reduce(
    (sum, job) => sum + Math.max(0, job.duration_minutes ?? 0),
    0
  );
  const pricedJobs = jobs.flatMap(job => mapAppointmentHubJobs(job));
  const subtotalCents = appointmentHubJobsSubtotalCents(pricedJobs);
  const vehicles = appointmentHubVehicleLines(pricedJobs);
  const discountCents = jobs.reduce(
    (sum, job) => sum + Math.max(0, job.discount_cents ?? 0),
    0
  );
  const discountLabel =
    jobs.map(job => job.discount_label?.trim()).find(Boolean) ?? null;
  const jobStartedAt =
    jobs.map(job => job.job_started_at?.trim()).find(Boolean) ?? null;

  const bookingStatus = jobs.some(job => job.status === 'cancelled')
    ? jobs.every(job => job.status === 'cancelled')
      ? 'cancelled'
      : asBookingStatus(primary.status)
    : jobs.every(job => job.status === 'completed')
      ? 'completed'
      : asBookingStatus(primary.status);

  const jobStatus = jobs.every(job => job.job_status === 'completed')
    ? 'completed'
    : jobs.some(job => job.job_status === 'in_progress')
      ? 'in_progress'
      : jobs.some(job => job.job_status === 'on_the_way')
        ? 'on_the_way'
        : asJobStatus(primary.job_status);

  const review = await loadAppointmentHubReview(admin, {
    businessId: primary.business_id,
    bookingId: primary.id,
    customerId: primary.customer_id,
    completed: bookingStatus === 'completed' || jobStatus === 'completed',
    remainingCents,
  });

  return {
    businessName: business?.business_name?.trim() || 'Your service provider',
    businessSlug:
      business?.business_slug?.trim() || primary.business_slug?.trim() || null,
    businessPhone:
      business?.phone_number_call?.trim() ||
      business?.phone_number_text?.trim() ||
      null,
    bookingStatus,
    jobStatus,
    workFinished: jobs.some(
      job =>
        job.work_handoff_status === 'notified' ||
        job.work_handoff_status === 'skipped'
    ),
    scheduledDate: primary.scheduled_date,
    startTime: primary.start_time,
    durationMinutes,
    jobStartedAt,
    locationKind: location.kind,
    locationTitle: location.title,
    locationDetail: location.detail,
    jobs: pricedJobs,
    vehicleLine: vehicles.length > 0 ? vehicles.join(', ') : null,
    payment: {
      subtotalCents: subtotalCents || totalCents,
      discountCents,
      discountLabel,
      totalCents:
        totalCents || Math.max(0, subtotalCents - discountCents + taxCents),
      paidCents,
      remainingCents,
      depositCents,
      taxCents,
      tipCents,
      closeoutLines,
      statusLabel: paymentCopy.statusLabel,
      note: paymentCopy.note,
      methodLabel,
      depositResolution:
        payments
          .map(row => row.deposit_resolution)
          .find(value => value === 'refunded' || value === 'kept') ?? null,
      refundStatus:
        payments
          .map(row => row.refund_status)
          .find(
            value =>
              value === 'pending' || value === 'succeeded' || value === 'failed'
          ) ?? null,
    },
    receiptPath: receiptCode ? getPublicInvoiceShortPath(receiptCode) : null,
    invoicePath: unpaidInvoice?.short_code
      ? getPublicBillPath(unpaidInvoice.short_code)
      : null,
    invoiceDue: Boolean(unpaidInvoice?.short_code),
    reviewKind: review.reviewKind,
    googleReviewUrl: review.googleReviewUrl,
    reviewSubmitted: review.reviewSubmitted,
  };
}
