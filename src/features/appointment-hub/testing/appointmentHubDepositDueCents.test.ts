import { describe, expect, it } from 'vitest';
import { appointmentHubDepositDueCents } from '../utils/appointmentHubDepositDueCents';

describe('appointmentHubDepositDueCents', () => {
  it('returns the unpaid deposit', () => {
    expect(
      appointmentHubDepositDueCents({
        remainingCents: 77900,
        paidCents: 0,
        depositCents: 5000,
      })
    ).toBe(5000);
  });

  it('returns zero after the deposit is paid', () => {
    expect(
      appointmentHubDepositDueCents({
        remainingCents: 72900,
        paidCents: 5000,
        depositCents: 5000,
      })
    ).toBe(0);
  });
});
