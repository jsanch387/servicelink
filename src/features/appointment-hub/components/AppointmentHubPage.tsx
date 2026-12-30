'use client';

import { Button } from '@/components/shared';
import { usPhoneTelHref } from '@/lib/formatUsPhone';
import {
  CalendarDaysIcon,
  ChatBubbleLeftIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import { useState } from 'react';
import type { AppointmentHubModel, AppointmentHubView } from '../types';
import { AppointmentHubPayDepositButton } from './AppointmentHubPayDepositButton';
import { AppointmentHubDetailsCard } from './AppointmentHubDetailsCard';
import { AppointmentHubReceiptDialog } from './AppointmentHubReceiptDialog';
import { AppointmentHubReviewCard } from './AppointmentHubReviewCard';
import { AppointmentHubServicesCard } from './AppointmentHubServicesCard';
import { downloadAppointmentHubCalendar } from '../utils/downloadAppointmentHubCalendar';
import { formatAppointmentHubMoney } from '../utils/formatAppointmentHubDisplay';
import { AppointmentHubPreviewBar } from './AppointmentHubPreviewBar';
import type { AppointmentHubPreviewState } from '../types';

const PRIMARY_BUTTON =
  '!bg-[#141210] !text-white hover:!bg-black focus-visible:ring-[#141210]/30 focus-visible:ring-offset-[#f2f0eb]';
const SECONDARY_BUTTON =
  '!border-[#e0ddd6] !bg-white !text-[#0f0f0f] hover:!bg-[#f7f5f0] focus-visible:ring-[#141210]/20 focus-visible:ring-offset-[#f2f0eb]';

function statusDotClass(tone: AppointmentHubView['statusTone']): string {
  if (tone === 'success') return 'bg-[#16a34a]';
  if (tone === 'warning') return 'bg-[#d97706]';
  if (tone === 'muted') return 'bg-[#888480]';
  return 'bg-[#0284c7]';
}

export function AppointmentHubPage({
  model,
  view,
  hubCode,
  previewCode,
  previewState,
}: {
  model: AppointmentHubModel;
  view: AppointmentHubView;
  hubCode: string;
  previewCode?: string | null;
  previewState?: AppointmentHubPreviewState | null;
}) {
  const tel = usPhoneTelHref(model.businessPhone);
  const sms = tel ? tel.replace(/^tel:/, 'sms:') : null;
  const closed =
    model.bookingStatus === 'cancelled' || model.bookingStatus === 'expired';
  const location = [model.locationTitle, model.locationDetail]
    .filter(Boolean)
    .join(', ');
  const serviceTitle =
    model.jobs.length === 1
      ? model.jobs[0].name
      : `${model.jobs.length} services`;
  const [receiptOpen, setReceiptOpen] = useState(false);

  const addToCalendar = () => {
    downloadAppointmentHubCalendar({
      title: serviceTitle,
      scheduledDate: model.scheduledDate,
      startTime: model.startTime,
      durationMinutes: model.durationMinutes,
      location,
      businessName: model.businessName,
    });
  };

  return (
    <main
      className={`min-h-screen bg-[#f2f0eb] px-4 pt-6 text-[#0f0f0f] ${
        previewCode ? 'pb-48' : 'pb-16'
      }`}
    >
      <div className="mx-auto flex w-full max-w-[500px] flex-col">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#e0ddd6] bg-white text-[13px] font-semibold text-[#0f0f0f]">
              {model.businessName.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold">
                {model.businessName}
              </p>
              <p className="text-[12px] text-[#888480]">Your appointment</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {sms ? (
              <Link
                href={sms}
                aria-label="Text the shop"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] border border-[#e0ddd6] bg-white text-[#0f0f0f]"
              >
                <ChatBubbleLeftIcon className="h-4 w-4" />
              </Link>
            ) : null}
            {tel ? (
              <Link
                href={tel}
                aria-label="Call the shop"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] border border-[#e0ddd6] bg-white text-[#0f0f0f]"
              >
                <PhoneIcon className="h-4 w-4" />
              </Link>
            ) : null}
          </div>
        </header>

        <div className="mt-6 flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${statusDotClass(view.statusTone)}`}
          />
          <p className="text-[13px] text-[#555250]">{view.statusLabel}</p>
        </div>
        <h1 className="mt-2 text-[28px] font-bold leading-[1.15] tracking-[-0.6px]">
          {view.headline}
        </h1>
        <p className="mt-2 text-[14px] leading-5 text-[#888480]">
          {view.supporting}
        </p>

        {view.showSteps ? (
          <ol className="mt-5 grid grid-cols-4 gap-2">
            {view.steps.map(step => (
              <li key={step.id}>
                <span
                  className={`block h-1 rounded-full ${
                    step.state === 'todo' ? 'bg-[#e0ddd6]' : 'bg-[#0f0f0f]'
                  }`}
                />
                <span
                  className={`mt-2 block text-[11px] ${
                    step.state === 'current'
                      ? 'font-semibold text-[#0f0f0f]'
                      : 'text-[#888480]'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        ) : null}

        {view.showAmountDue ? (
          <section className="mt-5">
            <p className="text-[13px] text-[#888480]">{view.dueLabel}</p>
            <p className="mt-1 text-[32px] font-semibold tracking-tight">
              {formatAppointmentHubMoney(view.dueCents)}
            </p>
          </section>
        ) : null}

        {view.showReview ? (
          <AppointmentHubReviewCard
            businessName={model.businessName}
            reviewKind={view.reviewKind}
            reviewSubmitted={model.reviewSubmitted}
            hubCode={hubCode}
            previewOnly={
              hubCode.trim().toLowerCase() === 'preview' ||
              Boolean(previewState)
            }
          />
        ) : null}

        {view.primaryAction ? (
          <div className="mt-5">
            {view.primaryAction.kind === 'calendar' ? null : view.primaryAction
                .href ? (
              <Button
                href={view.primaryAction.href}
                variant="solid"
                size="lg"
                fullWidth
                className={PRIMARY_BUTTON}
              >
                {view.primaryAction.label}
              </Button>
            ) : view.primaryAction.kind === 'pay' ? (
              <AppointmentHubPayDepositButton
                hubCode={hubCode}
                previewOnly={
                  hubCode.trim().toLowerCase() === 'preview' ||
                  Boolean(previewState)
                }
              />
            ) : (
              <Button
                type="button"
                variant="solid"
                size="lg"
                fullWidth
                className={PRIMARY_BUTTON}
              >
                {view.primaryAction.label}
              </Button>
            )}
          </div>
        ) : null}

        <AppointmentHubDetailsCard model={model} />
        <AppointmentHubServicesCard model={model} closed={closed} />

        {view.showCalendar ? (
          <Button
            type="button"
            variant="solid"
            size="lg"
            fullWidth
            className={`mt-3 ${PRIMARY_BUTTON}`}
            onClick={addToCalendar}
            icon={<CalendarDaysIcon className="h-5 w-5" aria-hidden />}
          >
            Add to calendar
          </Button>
        ) : null}

        {view.secondaryAction?.kind === 'calendar' ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            fullWidth
            className={`mt-3 ${SECONDARY_BUTTON}`}
            onClick={addToCalendar}
            icon={<CalendarDaysIcon className="h-5 w-5" aria-hidden />}
          >
            {view.secondaryAction.label}
          </Button>
        ) : null}

        {view.showCancel ? (
          <button
            type="button"
            className="mt-4 min-h-11 cursor-pointer text-center text-[14px] font-medium text-[#888480] hover:text-[#8a3b32]"
          >
            Cancel appointment
          </button>
        ) : null}

        {view.footerAction?.kind === 'receipt' ? (
          <button
            type="button"
            className="mt-5 min-h-11 cursor-pointer text-center text-[14px] font-medium text-[#555250]"
            onClick={() => setReceiptOpen(true)}
          >
            {view.footerAction.label}
          </button>
        ) : view.footerAction?.href ? (
          <Link
            href={view.footerAction.href}
            className="mt-5 block cursor-pointer text-center text-[14px] font-medium text-[#555250]"
          >
            {view.footerAction.label}
          </Link>
        ) : view.footerAction ? (
          <p className="mt-5 text-center text-[14px] font-medium text-[#555250]">
            {view.footerAction.label}
          </p>
        ) : null}
      </div>
      <AppointmentHubReceiptDialog
        model={model}
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
      />
      {previewCode ? (
        <AppointmentHubPreviewBar
          code={previewCode}
          active={previewState ?? null}
        />
      ) : null}
    </main>
  );
}
