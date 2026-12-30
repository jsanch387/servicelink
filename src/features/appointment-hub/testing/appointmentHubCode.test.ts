import { describe, expect, it } from 'vitest';
import {
  APPOINTMENT_HUB_CODE_LENGTH,
  generateAppointmentHubCode,
  isAppointmentHubCode,
} from '../utils/appointmentHubCode';

describe('appointmentHubCode', () => {
  it('mints a 12-character code that is not a UUID', () => {
    const code = generateAppointmentHubCode();
    expect(code).toHaveLength(APPOINTMENT_HUB_CODE_LENGTH);
    expect(isAppointmentHubCode(code)).toBe(true);
    expect(code).not.toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });

  it('rejects booking IDs and other guessable values', () => {
    expect(isAppointmentHubCode('5dae2f3c-6fc2-48f7-9e90-115be93654ce')).toBe(
      false
    );
    expect(isAppointmentHubCode('preview')).toBe(false);
    expect(isAppointmentHubCode('short')).toBe(false);
  });
});
