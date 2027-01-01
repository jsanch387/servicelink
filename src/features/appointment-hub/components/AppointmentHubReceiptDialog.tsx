'use client';

import { IconButton } from '@/components/shared';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useEffect } from 'react';
import type { AppointmentHubModel } from '../types';
import {
  formatAppointmentHubMoney,
  formatAppointmentHubWhen,
} from '../utils/formatAppointmentHubDisplay';
import { AppointmentHubCloseoutLines } from './AppointmentHubCloseoutLines';
import { AppointmentHubServiceLines } from './AppointmentHubServiceLines';

export function AppointmentHubReceiptDialog({
  model,
  open,
  onClose,
}: {
  model: AppointmentHubModel;
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const due = model.payment.remainingCents > 0;
  const partial =
    due && model.payment.paidCents > 0 && model.payment.remainingCents > 0;
  const when = formatAppointmentHubWhen(model.scheduledDate, model.startTime);
  const totalCents = model.payment.totalCents + model.payment.tipCents;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close receipt"
        className="absolute inset-0 cursor-pointer bg-[#0f0f0f]/75"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="appointment-hub-receipt-title"
        className="relative z-10 flex max-h-[min(640px,calc(100dvh-2rem))] w-full max-w-[500px] flex-col overflow-hidden rounded-[10px] border border-[#e0ddd6] bg-white shadow-[0_16px_48px_rgba(15,15,15,0.16)]"
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
          <div>
            <p
              id="appointment-hub-receipt-title"
              className="text-[15px] font-semibold text-[#0f0f0f]"
            >
              Receipt
            </p>
            <p className="text-[12px] text-[#888480]">{model.businessName}</p>
          </div>
          <IconButton
            icon={<XMarkIcon className="h-5 w-5" aria-hidden />}
            aria-label="Close receipt"
            onClick={onClose}
            className="!rounded-[10px] !bg-[#f2f0eb] !text-[#0f0f0f] hover:!bg-[#e8e4dc]"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <p className="text-[13px] text-[#555250]">{when}</p>
          {model.vehicleLine ? (
            <p className="mt-1 text-[13px] text-[#888480]">
              {model.vehicleLine}
            </p>
          ) : null}

          <div className="mt-4 space-y-2 border-t border-[#ebe8e1] pt-4">
            <AppointmentHubServiceLines jobs={model.jobs} />
            {model.payment.discountCents > 0 ? (
              <div className="flex justify-between gap-3 text-[14px] text-[#15803d]">
                <p>{model.payment.discountLabel || 'Discount'}</p>
                <p className="tabular-nums">
                  −{formatAppointmentHubMoney(model.payment.discountCents)}
                </p>
              </div>
            ) : null}
            <AppointmentHubCloseoutLines lines={model.payment.closeoutLines} />
            {model.payment.taxCents > 0 ? (
              <div className="flex justify-between gap-3 text-[14px] text-[#888480]">
                <p>Tax</p>
                <p className="tabular-nums">
                  {formatAppointmentHubMoney(model.payment.taxCents)}
                </p>
              </div>
            ) : null}
            {model.payment.tipCents > 0 ? (
              <div className="flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
                <p>Tip</p>
                <p className="tabular-nums">
                  {formatAppointmentHubMoney(model.payment.tipCents)}
                </p>
              </div>
            ) : null}
            {partial ? (
              <>
                <div className="flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
                  <p>Paid</p>
                  <p className="tabular-nums">
                    {formatAppointmentHubMoney(model.payment.paidCents)}
                  </p>
                </div>
                <div className="flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
                  <p>Amount due</p>
                  <p className="tabular-nums">
                    {formatAppointmentHubMoney(model.payment.remainingCents)}
                  </p>
                </div>
              </>
            ) : null}
            <div className="flex items-end justify-between gap-3 border-t border-[#ebe8e1] pt-3">
              <div>
                <p className="text-[15px] font-semibold text-[#0f0f0f]">
                  Total
                </p>
                <p className="text-[12px] text-[#888480]">
                  {due ? 'Due' : 'Paid'}
                </p>
              </div>
              <p className="text-[20px] font-semibold tabular-nums text-[#0f0f0f]">
                {formatAppointmentHubMoney(totalCents)}
              </p>
            </div>
          </div>

          {model.payment.methodLabel ? (
            <div className="mt-4 border-t border-[#ebe8e1] pt-4">
              <p className="text-[13px] font-medium text-[#888480]">Payment</p>
              <p className="mt-2 text-[14px] text-[#0f0f0f]">
                {model.payment.methodLabel}
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
