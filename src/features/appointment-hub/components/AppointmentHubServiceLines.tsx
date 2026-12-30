import type { AppointmentHubJob } from '../types';
import { formatAppointmentHubMoney } from '../utils/formatAppointmentHubDisplay';
import { groupAppointmentHubJobs } from '../utils/groupAppointmentHubJobs';

export function AppointmentHubServiceLines({
  jobs,
}: {
  jobs: AppointmentHubJob[];
}) {
  const groups = groupAppointmentHubJobs(jobs);
  const showVehicleHeaders =
    groups.filter(group => group.vehicleLine).length > 1;

  return (
    <div className="space-y-4">
      {groups.map(group => (
        <div key={`${group.vehicleLine ?? 'visit'}-${group.jobs[0]?.name}`}>
          {showVehicleHeaders && group.vehicleLine ? (
            <p className="mb-2 text-[13px] font-medium text-[#555250]">
              {group.vehicleLine}
            </p>
          ) : null}
          <div className="space-y-2">
            {group.jobs.map(job => (
              <div
                key={`${job.name}-${job.priceCents}-${job.vehicleLine ?? ''}`}
              >
                <div className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] text-[#0f0f0f]">{job.name}</p>
                    {job.detail ? (
                      <p className="text-[12px] text-[#888480]">{job.detail}</p>
                    ) : null}
                  </div>
                  <p className="shrink-0 text-[14px] tabular-nums text-[#0f0f0f]">
                    {formatAppointmentHubMoney(job.priceCents)}
                  </p>
                </div>
                {job.addOns.map(addOn => (
                  <div
                    key={`${job.name}-${addOn.name}-${addOn.priceCents}`}
                    className="mt-2 flex justify-between gap-3"
                  >
                    <p className="min-w-0 text-[13px] text-[#555250]">
                      {addOn.name}
                    </p>
                    <p className="shrink-0 text-[13px] tabular-nums text-[#555250]">
                      {formatAppointmentHubMoney(addOn.priceCents)}
                    </p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
