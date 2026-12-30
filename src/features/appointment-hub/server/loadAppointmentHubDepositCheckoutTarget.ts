import { paymentAccountsOf } from '@/features/payments/server/paymentAccountsQuery';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isAppointmentHubCode } from '../utils/appointmentHubCode';
import { appointmentHubDepositDueCents } from '../utils/appointmentHubDepositDueCents';

export type AppointmentHubDepositCheckoutTarget = {
  hubCode: string;
  visitId: string;
  bookingId: string;
  businessId: string;
  businessName: string;
  customerEmail: string | null;
  bookingStatus: string;
  depositDueCents: number;
  remainingCents: number;
  paidCents: number;
  totalCents: number;
  requiredOnlineAmountCents: number;
  paymentStatus: string;
  stripeAccountId: string;
};

type PaymentRow = {
  booking_id: string;
  payment_status: string | null;
  total_amount_cents: number | null;
  remaining_amount_cents: number | null;
  required_online_amount_cents: number | null;
  paid_online_amount_cents: number | null;
};

export async function loadAppointmentHubDepositCheckoutTarget(
  admin: SupabaseClient,
  hubCode: string
): Promise<AppointmentHubDepositCheckoutTarget | null> {
  const code = hubCode.trim();
  if (!isAppointmentHubCode(code)) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const { data: link, error: linkError } = await db
    .from('appointment_hub_links')
    .select('visit_id')
    .eq('code', code)
    .maybeSingle();

  const visitId =
    typeof link?.visit_id === 'string' ? link.visit_id.trim() : '';
  if (linkError || !visitId) return null;

  const { data: jobRows, error: jobsError } = await db
    .from('bookings')
    .select('id, business_id, status, customer_email, visit_job_index')
    .eq('visit_id', visitId)
    .order('visit_job_index', { ascending: true });

  const jobs = (
    (jobRows ?? []) as Array<{
      id?: string;
      business_id?: string;
      status?: string | null;
      customer_email?: string | null;
    }>
  ).filter(row => row.id);
  if (jobsError || jobs.length === 0) return null;

  const primary = jobs[0];
  const bookingIds = jobs.map(job => String(job.id));
  const businessId = String(primary.business_id ?? '').trim();
  if (!businessId) return null;

  const [{ data: paymentRows }, { data: business }, account] =
    await Promise.all([
      db
        .from('booking_payments')
        .select(
          'booking_id, payment_status, total_amount_cents, remaining_amount_cents, required_online_amount_cents, paid_online_amount_cents'
        )
        .in('booking_id', bookingIds),
      db
        .from('business_profiles')
        .select('business_name')
        .eq('id', businessId)
        .maybeSingle(),
      loadChargesEnabledAccount(admin, businessId),
    ]);

  if (!account) return null;

  const payments = (paymentRows ?? []) as PaymentRow[];
  const depositPayment =
    payments.find(row => (row.required_online_amount_cents ?? 0) > 0) ??
    payments[0];
  if (!depositPayment) return null;

  const totalCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.total_amount_cents ?? 0),
    0
  );
  const remainingCents = payments.reduce(
    (sum, row) => sum + Math.max(0, row.remaining_amount_cents ?? 0),
    0
  );
  const paidCents = Math.max(
    0,
    payments.reduce(
      (sum, row) => sum + Math.max(0, row.paid_online_amount_cents ?? 0),
      0
    )
  );
  const requiredOnlineAmountCents = Math.max(
    0,
    depositPayment.required_online_amount_cents ?? 0
  );
  const depositDueCents = appointmentHubDepositDueCents({
    remainingCents,
    paidCents,
    depositCents: requiredOnlineAmountCents,
  });

  const email =
    typeof primary.customer_email === 'string'
      ? primary.customer_email.trim()
      : '';

  return {
    hubCode: code,
    visitId,
    bookingId: String(depositPayment.booking_id),
    businessId,
    businessName: business?.business_name?.trim() || 'your service provider',
    customerEmail: email.includes('@') ? email : null,
    bookingStatus: String(primary.status ?? ''),
    depositDueCents,
    remainingCents,
    paidCents,
    totalCents,
    requiredOnlineAmountCents,
    paymentStatus: String(depositPayment.payment_status ?? ''),
    stripeAccountId: account.stripeAccountId,
  };
}

async function loadChargesEnabledAccount(
  admin: SupabaseClient,
  businessId: string
): Promise<{ stripeAccountId: string } | null> {
  const { data, error } = await paymentAccountsOf(
    admin as SupabaseClient<Database>
  )
    .select('stripe_account_id, charges_enabled, onboarding_status')
    .eq('business_id', businessId)
    .maybeSingle();

  if (error || !data) return null;

  const stripeAccountId =
    typeof data.stripe_account_id === 'string'
      ? data.stripe_account_id.trim()
      : '';
  if (
    !stripeAccountId ||
    data.charges_enabled !== true ||
    data.onboarding_status !== 'complete'
  ) {
    return null;
  }

  return { stripeAccountId };
}
