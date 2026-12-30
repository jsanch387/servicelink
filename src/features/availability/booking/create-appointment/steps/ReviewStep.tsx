'use client';

import { GlassCard, nativeCheckboxSmClassName } from '@/components/shared';
import {
  depositDueNowCents,
  quotePublicBookingSalesTax,
} from '@/features/availability/booking/utils/publicBookingSalesTax';
import { formatDurationMinutes } from '@/features/availability/booking/utils/formatDuration';
import { formatSalesTaxRateLabel } from '@/features/payments/utils/salesTaxRate';
import type { PublicActiveSale } from '@/features/marketing/types/publicActiveSale';
import { computeBookingSalePricing } from '@/features/marketing/utils/computeBookingSalePricing';
import { formatPublicSaleDiscountLabel } from '@/features/marketing/utils/formatPublicSaleDiscountLabel';
import { formatUsPhoneDigits } from '@/lib/formatUsPhone';
import React, { useId, useMemo } from 'react';
import { AddAnotherJobCard } from '../components/AddAnotherJobCard';
import { OwnerDepositReviewCard } from '../components/OwnerDepositReviewCard';
import type { OwnerCreateDepositLockReason } from '@/features/availability/booking/utils/ownerCreateDepositAvailability';
import type {
  CreateAppointmentAddress,
  CreateAppointmentCustomer,
  CreateAppointmentJobSnapshot,
  CreateAppointmentLocationType,
} from '../types';
import { formatCatalogPriceCents } from '../utils/catalogServiceHelpers';

function formatReviewDate(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00`);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  const ampm = h < 12 ? 'AM' : 'PM';
  return m === 0
    ? `${h12} ${ampm}`
    : `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function formatAddressLines(address: CreateAppointmentAddress): string[] {
  const street = address.street.trim();
  const unit = address.unit.trim();
  const line1 = [street, unit].filter(Boolean).join(', ');

  const city = address.city.trim();
  const state = address.state.trim();
  const zip = address.zip.trim();
  const cityState = [city, state].filter(Boolean).join(', ');
  const line2 = [cityState, zip].filter(Boolean).join(' ');

  return [line1, line2].filter(Boolean);
}

function jobLineTotalCents(job: CreateAppointmentJobSnapshot): number {
  return (
    job.servicePriceCents +
    job.selectedAddOns.reduce((s, a) => s + a.priceCents, 0)
  );
}

export interface ReviewStepProps {
  jobs: CreateAppointmentJobSnapshot[];
  customer: CreateAppointmentCustomer;
  locationType: CreateAppointmentLocationType | null;
  address: CreateAppointmentAddress;
  scheduledDate: string | null;
  startTime: string | null;
  notes?: string;
  activeSale?: PublicActiveSale | null;
  applySale: boolean;
  onApplySaleChange: (apply: boolean) => void;
  canAddAnotherJob: boolean;
  onAddAnotherJob?: () => void;
  addAnotherDisabled?: boolean;
  /** Membership Book visit: show Membership instead of $0; hide sale toggle. */
  membershipCovered?: boolean;
  /** Business sales tax, applied once on the visit after the sale. */
  salesTaxEnabled?: boolean;
  salesTaxRateBps?: number;
  depositType?: 'fixed' | 'percent';
  depositValue?: number;
  depositLockedReason?: OwnerCreateDepositLockReason | null;
  requireDeposit?: boolean;
  onRequireDepositChange?: (require: boolean) => void;
}

export function ReviewStep({
  jobs,
  customer,
  locationType,
  address,
  scheduledDate,
  startTime,
  notes,
  activeSale = null,
  applySale,
  onApplySaleChange,
  canAddAnotherJob: showAddJob,
  onAddAnotherJob,
  addAnotherDisabled = false,
  membershipCovered = false,
  salesTaxEnabled = false,
  salesTaxRateBps = 0,
  depositType = 'percent',
  depositValue = 0,
  depositLockedReason = null,
  requireDeposit = false,
  onRequireDepositChange,
}: ReviewStepProps) {
  const visitSubtotalCents = useMemo(
    () => jobs.reduce((s, j) => s + jobLineTotalCents(j), 0),
    [jobs]
  );
  const visitDuration = useMemo(
    () => jobs.reduce((s, j) => s + j.durationMinutes, 0),
    [jobs]
  );

  const salePricing = useMemo(
    () =>
      computeBookingSalePricing(visitSubtotalCents, activeSale, scheduledDate),
    [visitSubtotalCents, activeSale, scheduledDate]
  );

  const showSaleToggle = Boolean(activeSale) && !membershipCovered;
  const saleApplied =
    !membershipCovered && applySale && salePricing.saleApplies;
  const discountCents = saleApplied ? salePricing.discountCents : 0;
  const priceAfterDiscountCents = saleApplied
    ? salePricing.estimatedTotalCents
    : visitSubtotalCents;
  const salesTax = useMemo(
    () =>
      quotePublicBookingSalesTax({
        priceAfterDiscountCents,
        taxEnabled: salesTaxEnabled && !membershipCovered,
        taxRateBps: salesTaxRateBps,
      }),
    [
      priceAfterDiscountCents,
      salesTaxEnabled,
      salesTaxRateBps,
      membershipCovered,
    ]
  );
  const visitTotalCents = salesTax.totalCents;
  const taxRateLabel = formatSalesTaxRateLabel(salesTax.rateBps);
  const depositCents =
    !membershipCovered && depositValue > 0 && visitTotalCents > 0
      ? depositDueNowCents({
          depositsEnabled: true,
          depositType,
          depositValue,
          totalCents: visitTotalCents,
        })
      : 0;
  const showDepositToggle =
    Boolean(onRequireDepositChange) &&
    !membershipCovered &&
    visitTotalCents > 0;
  const depositLocked = depositLockedReason != null;
  const depositOn = showDepositToggle && requireDeposit && !depositLocked;
  const depositAmountLabel = formatCatalogPriceCents(depositCents);
  const depositHint =
    depositCents > 0
      ? depositType === 'percent'
        ? `${depositValue}% · ${depositAmountLabel} due to hold this appointment.`
        : `${depositAmountLabel} due to hold this appointment.`
      : 'Hold this appointment with a deposit.';

  const saleDiscountLabel = activeSale
    ? formatPublicSaleDiscountLabel(
        activeSale.discountType,
        activeSale.discountValue,
        'off'
      )
    : null;

  const applySaleLabelId = useId();
  const applySaleLabel = activeSale
    ? saleDiscountLabel
      ? `Apply ${activeSale.name} · ${saleDiscountLabel}`
      : `Apply ${activeSale.name}`
    : 'Apply sale';

  const addressLines = formatAddressLines(address);

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-zinc-200">Summary</p>

      {jobs.map(job => {
        const vehicleLine = [
          job.vehicle.year,
          job.vehicle.make,
          job.vehicle.model,
        ]
          .map(s => s.trim())
          .filter(Boolean)
          .join(' ');
        return (
          <GlassCard
            key={job.localId}
            padding="md"
            rounded="rounded-2xl"
            blurColor="bg-zinc-500"
            showBlur
            className="w-full"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-snug text-white [overflow-wrap:anywhere]">
                  {job.serviceName}
                </p>
                {vehicleLine ? (
                  <p className="mt-1 text-xs leading-snug text-zinc-400">
                    {vehicleLine}
                  </p>
                ) : null}
              </div>
              <p className="shrink-0 tabular-nums text-zinc-300">
                {membershipCovered && job.servicePriceCents === 0
                  ? 'Membership'
                  : formatCatalogPriceCents(job.servicePriceCents)}
              </p>
            </div>

            {job.selectedAddOns.length > 0 ? (
              <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm text-zinc-400">
                {job.selectedAddOns.map(a => (
                  <li
                    key={a.id}
                    className="flex items-start justify-between gap-3"
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {a.name}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatCatalogPriceCents(a.priceCents)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </GlassCard>
        );
      })}

      <div className="space-y-3">
        <GlassCard
          padding="md"
          rounded="rounded-2xl"
          blurColor="bg-zinc-500"
          showBlur
          className="w-full"
        >
          <div className="space-y-2 text-sm">
            {saleApplied ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400">Subtotal</span>
                  <span className="tabular-nums text-zinc-300">
                    {formatCatalogPriceCents(visitSubtotalCents)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400">
                    {saleDiscountLabel ? `Sale · ${saleDiscountLabel}` : 'Sale'}
                  </span>
                  <span className="tabular-nums text-emerald-400">
                    −{formatCatalogPriceCents(discountCents)}
                  </span>
                </div>
              </>
            ) : null}
            {salesTax.taxCents > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-zinc-400">
                  {taxRateLabel ? `Tax (${taxRateLabel})` : 'Tax'}
                </span>
                <span className="tabular-nums text-zinc-300">
                  {formatCatalogPriceCents(salesTax.taxCents)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-white">
                {jobs.length > 1 ? 'Visit total' : 'Total'}
              </span>
              <span className="font-medium tabular-nums text-white">
                {membershipCovered && visitTotalCents === 0
                  ? 'Membership'
                  : formatCatalogPriceCents(visitTotalCents)}
              </span>
            </div>
            {depositOn ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400">Deposit due</span>
                  <span className="tabular-nums text-zinc-300">
                    {depositAmountLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400">Due at visit</span>
                  <span className="tabular-nums text-zinc-300">
                    {formatCatalogPriceCents(
                      Math.max(0, visitTotalCents - depositCents)
                    )}
                  </span>
                </div>
              </>
            ) : null}
          </div>
        </GlassCard>

        {showSaleToggle && activeSale ? (
          <div className="space-y-1 px-0.5 pb-2">
            <label
              htmlFor={applySaleLabelId}
              className="flex cursor-pointer items-center gap-2.5"
            >
              <input
                id={applySaleLabelId}
                type="checkbox"
                checked={applySale}
                onChange={e => onApplySaleChange(e.target.checked)}
                className={`cursor-pointer ${nativeCheckboxSmClassName}`}
              />
              <span className="min-w-0 text-sm text-zinc-200">
                {applySaleLabel}
              </span>
            </label>
            {applySale && !salePricing.saleApplies ? (
              <p className="pl-6 text-sm text-zinc-500">
                This sale doesn’t apply on the selected date.
              </p>
            ) : null}
          </div>
        ) : null}

        {showDepositToggle ? (
          <OwnerDepositReviewCard
            hint={depositHint}
            checked={requireDeposit}
            lockedReason={depositLockedReason}
            onCheckedChange={next => onRequireDepositChange?.(next)}
          />
        ) : null}
      </div>

      <GlassCard
        padding="md"
        rounded="rounded-2xl"
        blurColor="bg-zinc-500"
        showBlur
        className="w-full"
      >
        <div className="space-y-4 text-sm">
          <div>
            <p className="text-sm text-zinc-500">Schedule</p>
            <p className="mt-1 text-white">
              {scheduledDate ? formatReviewDate(scheduledDate) : '—'}
            </p>
            <p className="mt-0.5 text-zinc-400">
              {startTime ? formatTime12(startTime) : '—'}
              {visitDuration > 0
                ? ` · ${formatDurationMinutes(visitDuration)}`
                : ''}
            </p>
          </div>
          <div className="h-px bg-white/10" aria-hidden />
          <div>
            <p className="text-sm text-zinc-500">Customer</p>
            <p className="mt-1 font-medium text-white">
              {customer.fullName.trim() || '—'}
            </p>
            {customer.phone.trim() ? (
              <p className="mt-0.5 text-zinc-400">
                {formatUsPhoneDigits(customer.phone)}
              </p>
            ) : null}
            {customer.email.trim() ? (
              <p className="mt-0.5 text-zinc-400">{customer.email.trim()}</p>
            ) : null}
          </div>
          <div className="h-px bg-white/10" aria-hidden />
          <div>
            <p className="text-sm text-zinc-500">
              {locationType === 'shop' ? 'Shop address' : 'Service address'}
            </p>
            {addressLines.length > 0 ? (
              <div className="mt-1 space-y-0.5 text-zinc-300">
                {addressLines.map(line => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-zinc-300">—</p>
            )}
          </div>
          {notes?.trim() ? (
            <>
              <div className="h-px bg-white/10" aria-hidden />
              <div>
                <p className="text-sm text-zinc-500">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-zinc-300">
                  {notes.trim()}
                </p>
              </div>
            </>
          ) : null}
        </div>
      </GlassCard>

      {showAddJob && onAddAnotherJob ? (
        <AddAnotherJobCard
          onPress={onAddAnotherJob}
          disabled={addAnotherDisabled}
        />
      ) : null}
    </div>
  );
}
