import type { AppointmentHubCloseoutLine } from '../types';
import { formatAppointmentHubMoney } from '../utils/formatAppointmentHubDisplay';

export function AppointmentHubCloseoutLines({
  lines,
}: {
  lines: AppointmentHubCloseoutLine[];
}) {
  if (lines.length === 0) return null;

  return (
    <>
      {lines.map(line => (
        <div
          key={`${line.kind}-${line.label}-${line.amountCents}`}
          className={`flex justify-between gap-3 text-[14px] ${
            line.kind === 'discount' ? 'text-[#15803d]' : 'text-[#0f0f0f]'
          }`}
        >
          <p>{line.label}</p>
          <p className="tabular-nums">
            {line.kind === 'discount' ? '−' : null}
            {formatAppointmentHubMoney(line.amountCents)}
          </p>
        </div>
      ))}
    </>
  );
}
