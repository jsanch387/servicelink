import { VehicleIcon } from '@/icons/VehicleIcon';
import { CalendarDaysIcon, MapPinIcon } from '@heroicons/react/24/outline';
import type { AppointmentHubModel } from '../types';
import {
  formatAppointmentHubDuration,
  formatAppointmentHubWhen,
} from '../utils/formatAppointmentHubDisplay';
import { appointmentHubVehicleLines } from '../utils/groupAppointmentHubJobs';

const CARD =
  'rounded-[10px] border border-[#e0ddd6] bg-white p-4 shadow-[0_2px_8px_rgba(15,15,15,0.04)]';

export function AppointmentHubDetailsCard({
  model,
}: {
  model: AppointmentHubModel;
}) {
  const when = formatAppointmentHubWhen(model.scheduledDate, model.startTime);
  const duration = formatAppointmentHubDuration(model.durationMinutes);
  const vehicles = appointmentHubVehicleLines(model.jobs, model.vehicleLine);

  return (
    <section className={`mt-5 ${CARD}`}>
      <p className="text-[13px] font-medium text-[#888480]">Details</p>
      <div className="mt-3 flex items-start gap-3">
        <CalendarDaysIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#555250]" />
        <div>
          <p className="text-[15px] font-semibold">{when}</p>
          <p className="text-[13px] text-[#888480]">About {duration}</p>
        </div>
      </div>
      <div className="mt-3 flex items-start gap-3">
        <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#555250]" />
        <div>
          <p className="text-[15px] font-semibold">{model.locationTitle}</p>
          {model.locationDetail ? (
            <p className="text-[13px] text-[#888480]">{model.locationDetail}</p>
          ) : null}
        </div>
      </div>
      {vehicles.length > 0 ? (
        <div className="mt-3 flex items-start gap-3">
          <VehicleIcon
            className="mt-0.5 h-5 w-5 shrink-0 text-[#555250]"
            strokeWidth={1.5}
          />
          <div className="space-y-1">
            {vehicles.map(vehicle => (
              <p
                key={vehicle}
                className="text-[15px] font-medium text-[#555250]"
              >
                {vehicle}
              </p>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
