/**
 * After a request is approved, attach the shop deposit when deposits are on
 * and Stripe can collect it. Approval still succeeds if the deposit cannot
 * be required.
 */

import { assertOwnerCreateDepositReady } from '@/features/availability/booking/server/assertOwnerCreateDepositReady';
import { resolveOwnerCreateDepositAmount } from '@/features/availability/booking/utils/resolveOwnerCreateDeposit';
import { paymentSettingsOf } from '@/features/payments/server/paymentSettingsQuery';
import type { Database } from '@/libs/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';

export type AttachedApprovedRequestDeposit = {
  depositType: 'fixed' | 'percent';
  depositValue: number;
  depositCents: number;
  totalCents: number;
  currency: string;
};

type PaymentSettingsRow = {
  payments_enabled?: boolean | null;
  deposits_enabled?: boolean | null;
  deposit_type?: string | null;
  deposit_value?: number | null;
  currency?: string | null;
};

type PaymentRow = {
  payment_method_selected?: string | null;
  total_amount_cents?: number | null;
  required_online_amount_cents?: number | null;
  paid_online_amount_cents?: number | null;
  currency?: string | null;
};

export async function attachApprovedRequestDeposit(
  supabase: SupabaseClient<Database>,
  input: { businessId: string; bookingId: string }
): Promise<AttachedApprovedRequestDeposit | null> {
  const businessId = input.businessId.trim();
  const bookingId = input.bookingId.trim();
  if (!businessId || !bookingId) return null;

  try {
    const { data: settingsRow, error: settingsError } = await paymentSettingsOf(
      supabase
    )
      .select(
        'payments_enabled, deposits_enabled, deposit_type, deposit_value, currency'
      )
      .eq('business_id', businessId)
      .maybeSingle();
    if (settingsError) {
      console.warn('[approve-request-deposit] payment settings failed', {
        bookingId,
        code: settingsError.code ?? 'unknown',
      });
      return null;
    }

    const settings = settingsRow as PaymentSettingsRow | null;
    if (
      settings?.payments_enabled !== true ||
      settings.deposits_enabled !== true
    ) {
      return null;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: paymentRow, error: paymentError } = await (supabase as any)
      .from('booking_payments')
      .select(
        'payment_method_selected, total_amount_cents, required_online_amount_cents, paid_online_amount_cents, currency'
      )
      .eq('booking_id', bookingId)
      .maybeSingle();
    if (paymentError || !paymentRow) {
      console.warn('[approve-request-deposit] payment row missing', {
        bookingId,
        code: paymentError?.code ?? 'missing',
      });
      return null;
    }

    const payment = paymentRow as PaymentRow;
    const method = String(payment.payment_method_selected ?? '')
      .trim()
      .toLowerCase();
    if (method === 'membership') return null;
    if (Math.max(0, Number(payment.paid_online_amount_cents) || 0) > 0) {
      return null;
    }
    if (Math.max(0, Number(payment.required_online_amount_cents) || 0) > 0) {
      return null;
    }

    const totalCents = Math.max(
      0,
      Math.round(Number(payment.total_amount_cents) || 0)
    );
    const depositType = settings.deposit_type === 'fixed' ? 'fixed' : 'percent';
    const depositValueRaw = Number(settings.deposit_value);
    const depositValue = Number.isFinite(depositValueRaw)
      ? Math.max(0, Math.round(depositValueRaw))
      : 0;

    const amount = resolveOwnerCreateDepositAmount({
      requireDeposit: true,
      membershipCovered: false,
      depositType,
      depositValue,
      totalCents,
    });
    if (!amount.ok || !amount.required) return null;

    const ready = await assertOwnerCreateDepositReady(supabase, {
      businessId,
      paymentsEnabled: true,
      depositsEnabled: true,
    });
    if (!ready.ok) return null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any)
      .from('booking_payments')
      .update({
        payment_status: 'awaiting_payment',
        payment_method_selected: 'none',
        required_online_amount_cents: amount.depositCents,
        deposit_type: amount.depositType,
        deposit_value: amount.depositValue,
      })
      .eq('booking_id', bookingId)
      .eq('business_id', businessId);
    if (updateError) {
      console.warn('[approve-request-deposit] payment update failed', {
        bookingId,
        code: updateError.code ?? 'unknown',
      });
      return null;
    }

    const currency =
      payment.currency?.trim() || settings.currency?.trim() || 'usd';
    return {
      depositType: amount.depositType,
      depositValue: amount.depositValue,
      depositCents: amount.depositCents,
      totalCents,
      currency,
    };
  } catch (error) {
    console.warn('[approve-request-deposit] attach failed', {
      bookingId,
      message:
        error instanceof Error ? error.message.slice(0, 200) : String(error),
    });
    return null;
  }
}
