import { getPublicAppointmentHubPath } from '@/constants/routes';
import {
  APPOINTMENT_HUB_PREVIEW_STATES,
  type AppointmentHubPreviewState,
} from '../types';

const LABELS: Record<AppointmentHubPreviewState, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  deposit_due: 'Deposit due',
  deposit_paid: 'Deposit paid',
  on_the_way: 'On the way',
  in_progress: 'In progress',
  finished: 'Finished',
  complete: 'Complete',
  complete_google: 'Google review',
  complete_due: 'Complete + due',
  complete_balance: 'Balance due',
  cancelled: 'Cancelled',
};

export function AppointmentHubPreviewBar({
  code,
  active,
}: {
  code: string;
  active: AppointmentHubPreviewState | null;
}) {
  const base = getPublicAppointmentHubPath(code);

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e0ddd6] bg-[#f2f0eb]/95 px-4 py-3 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[500px] flex-col">
        <p className="text-[12px] font-medium text-[#888480]">
          Preview states · development only
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {APPOINTMENT_HUB_PREVIEW_STATES.map(state => {
            const href = `${base}?preview=${state}`;
            const selected = active === state;
            return (
              <a
                key={state}
                href={href}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
                  selected
                    ? 'bg-[#0f0f0f] text-white'
                    : 'bg-white text-[#555250] hover:bg-[#e8e4dc]'
                }`}
              >
                {LABELS[state]}
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
