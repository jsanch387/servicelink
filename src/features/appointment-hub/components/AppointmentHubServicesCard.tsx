import type { AppointmentHubModel } from '../types';
import { formatAppointmentHubMoney } from '../utils/formatAppointmentHubDisplay';
import { AppointmentHubCloseoutLines } from './AppointmentHubCloseoutLines';
import { AppointmentHubServiceLines } from './AppointmentHubServiceLines';

const CARD =
  'rounded-[10px] border border-[#e0ddd6] bg-white p-4 shadow-[0_2px_8px_rgba(15,15,15,0.04)]';

export function AppointmentHubServicesCard({
  model,
  closed,
}: {
  model: AppointmentHubModel;
  closed: boolean;
}) {
  const paidInFull = model.payment.remainingCents <= 0 && !closed;
  const depositDue =
    !closed &&
    model.payment.depositCents > 0 &&
    model.payment.paidCents < model.payment.depositCents &&
    model.payment.remainingCents > 0;
  const partialPaid =
    !closed && model.payment.paidCents > 0 && model.payment.remainingCents > 0;

  return (
    <section className={`mt-3 ${CARD}`}>
      <p className="text-[13px] font-medium text-[#888480]">Services</p>
      <div className="mt-3">
        <AppointmentHubServiceLines jobs={model.jobs} />
      </div>
      {model.payment.discountCents > 0 ? (
        <div className="mt-3 flex justify-between gap-3 text-[14px] text-[#15803d]">
          <p>{model.payment.discountLabel || 'Discount'}</p>
          <p className="tabular-nums">
            −{formatAppointmentHubMoney(model.payment.discountCents)}
          </p>
        </div>
      ) : null}
      {model.payment.closeoutLines.length > 0 ? (
        <div className="mt-3 space-y-2">
          <AppointmentHubCloseoutLines lines={model.payment.closeoutLines} />
        </div>
      ) : null}
      {model.payment.taxCents > 0 ? (
        <div className="mt-2 flex justify-between gap-3 text-[14px] text-[#888480]">
          <p>Tax</p>
          <p className="tabular-nums">
            {formatAppointmentHubMoney(model.payment.taxCents)}
          </p>
        </div>
      ) : null}
      {model.payment.tipCents > 0 ? (
        <div className="mt-2 flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
          <p>Tip</p>
          <p className="tabular-nums">
            {formatAppointmentHubMoney(model.payment.tipCents)}
          </p>
        </div>
      ) : null}
      <div className="-mx-4 mt-3 flex items-end justify-between gap-3 border-t border-[#ebe8e1] px-4 pt-3">
        <div>
          <p className="text-[15px] font-semibold text-[#0f0f0f]">Total</p>
          <p className="text-[12px] text-[#888480]">
            {closed
              ? 'Closed'
              : paidInFull
                ? 'Paid'
                : model.payment.statusLabel}
          </p>
        </div>
        <p className="text-[20px] font-semibold tabular-nums text-[#0f0f0f]">
          {formatAppointmentHubMoney(
            model.payment.totalCents + model.payment.tipCents
          )}
        </p>
      </div>
      {depositDue ? (
        <div className="mt-3 flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
          <p>Deposit due</p>
          <p className="tabular-nums">
            {formatAppointmentHubMoney(
              Math.min(
                model.payment.remainingCents,
                model.payment.depositCents - model.payment.paidCents
              )
            )}
          </p>
        </div>
      ) : null}
      {partialPaid ? (
        <div className="mt-3 space-y-2">
          <div className="flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
            <p>Paid</p>
            <p className="tabular-nums">
              {formatAppointmentHubMoney(model.payment.paidCents)}
            </p>
          </div>
          <div className="flex justify-between gap-3 text-[14px] text-[#0f0f0f]">
            <p>Remaining</p>
            <p className="tabular-nums">
              {formatAppointmentHubMoney(model.payment.remainingCents)}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
