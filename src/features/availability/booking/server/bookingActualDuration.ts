/**
 * Actual visit clock (job_started → work_finished → seconds at job_completed).
 * Separate from bookings.duration_minutes (booked length).
 */

/** Whole seconds between start and finish, or null if either stamp is missing / invalid. */
export function computeActualDurationSeconds(
  jobStartedAt: string | Date | null | undefined,
  jobFinishedAt: string | Date | null | undefined
): number | null {
  if (jobStartedAt == null || jobFinishedAt == null) return null;

  const startedMs =
    jobStartedAt instanceof Date
      ? jobStartedAt.getTime()
      : Date.parse(String(jobStartedAt));
  const finishedMs =
    jobFinishedAt instanceof Date
      ? jobFinishedAt.getTime()
      : Date.parse(String(jobFinishedAt));

  if (!Number.isFinite(startedMs) || !Number.isFinite(finishedMs)) return null;
  if (finishedMs < startedMs) return null;

  return Math.floor((finishedMs - startedMs) / 1000);
}

export type BookingDurationPrior = {
  job_started_at?: string | null;
  job_finished_at?: string | null;
  actual_duration_seconds?: number | null;
};

/**
 * Fields to merge into the job_completed booking update.
 * Empty when duration already set or stamps are incomplete.
 */
export function actualDurationFieldsForComplete(
  prior: BookingDurationPrior | null | undefined
): { actual_duration_seconds: number } | Record<string, never> {
  if (!prior || prior.actual_duration_seconds != null) {
    return {};
  }
  const seconds = computeActualDurationSeconds(
    prior.job_started_at,
    prior.job_finished_at
  );
  if (seconds === null) return {};
  return { actual_duration_seconds: seconds };
}
