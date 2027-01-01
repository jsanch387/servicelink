import type { AppointmentHubJob } from '../types';

export function appointmentHubVehicleLines(
  jobs: AppointmentHubJob[],
  fallback?: string | null
): string[] {
  const unique = [
    ...new Set(
      jobs
        .map(job => job.vehicleLine?.trim())
        .filter((line): line is string => Boolean(line))
    ),
  ];
  if (unique.length > 0) return unique;
  const fallbackLine = fallback?.trim();
  return fallbackLine ? [fallbackLine] : [];
}

export function groupAppointmentHubJobs(jobs: AppointmentHubJob[]): {
  vehicleLine: string | null;
  jobs: AppointmentHubJob[];
}[] {
  const groups: { vehicleLine: string | null; jobs: AppointmentHubJob[] }[] =
    [];

  for (const job of jobs) {
    const vehicleLine = job.vehicleLine?.trim() || null;
    const last = groups[groups.length - 1];
    if (last && last.vehicleLine === vehicleLine) {
      last.jobs.push(job);
      continue;
    }
    groups.push({ vehicleLine, jobs: [job] });
  }

  return groups;
}
