import { describe, expect, it } from 'vitest';

import {
  actualDurationFieldsForComplete,
  computeActualDurationSeconds,
} from '../server/bookingActualDuration';

describe('computeActualDurationSeconds', () => {
  it('returns whole seconds including multi-hour spans', () => {
    expect(
      computeActualDurationSeconds(
        '2026-12-03T15:00:00.000Z',
        '2026-12-03T18:05:09.000Z'
      )
    ).toBe(11109);
  });

  it('returns null when either timestamp is missing', () => {
    expect(
      computeActualDurationSeconds(null, '2026-12-03T18:00:00.000Z')
    ).toBeNull();
    expect(
      computeActualDurationSeconds('2026-12-03T15:00:00.000Z', null)
    ).toBeNull();
    expect(computeActualDurationSeconds(null, null)).toBeNull();
  });

  it('returns null when finished is before started', () => {
    expect(
      computeActualDurationSeconds(
        '2026-12-03T18:00:00.000Z',
        '2026-12-03T15:00:00.000Z'
      )
    ).toBeNull();
  });
});

describe('actualDurationFieldsForComplete', () => {
  it('stores the second difference when both stamps exist and duration is unset', () => {
    expect(
      actualDurationFieldsForComplete({
        job_started_at: '2026-12-03T15:00:00.000Z',
        job_finished_at: '2026-12-03T18:05:09.000Z',
        actual_duration_seconds: null,
      })
    ).toEqual({ actual_duration_seconds: 11109 });
  });

  it('leaves duration unset when either stamp is missing', () => {
    expect(
      actualDurationFieldsForComplete({
        job_started_at: '2026-12-03T15:00:00.000Z',
        job_finished_at: null,
        actual_duration_seconds: null,
      })
    ).toEqual({});
  });

  it('does not recompute when duration is already set', () => {
    expect(
      actualDurationFieldsForComplete({
        job_started_at: '2026-12-03T15:00:00.000Z',
        job_finished_at: '2026-12-03T18:05:09.000Z',
        actual_duration_seconds: 42,
      })
    ).toEqual({});
  });
});
