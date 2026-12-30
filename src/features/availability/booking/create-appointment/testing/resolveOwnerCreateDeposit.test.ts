import { describe, expect, it } from 'vitest';
import { resolveOwnerCreateDepositAmount } from '@/features/availability/booking/utils/resolveOwnerCreateDeposit';

describe('resolveOwnerCreateDepositAmount', () => {
  it('skips a deposit when the owner leaves the toggle off', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: false,
        membershipCovered: false,
        depositType: 'fixed',
        depositValue: 5000,
        totalCents: 20000,
      })
    ).toEqual({ ok: true, required: false });
  });

  it('skips a deposit on a membership visit', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: true,
        membershipCovered: true,
        depositType: 'percent',
        depositValue: 50,
        totalCents: 0,
      })
    ).toEqual({ ok: true, required: false });
  });

  it('uses the shop percent even when public deposits are off', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: true,
        membershipCovered: false,
        depositType: 'percent',
        depositValue: 25,
        totalCents: 20000,
      })
    ).toEqual({
      ok: true,
      required: true,
      depositType: 'percent',
      depositValue: 25,
      depositCents: 5000,
    });
  });

  it('caps a fixed deposit at the visit total', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: true,
        membershipCovered: false,
        depositType: 'fixed',
        depositValue: 9000,
        totalCents: 4000,
      })
    ).toEqual({
      ok: true,
      required: true,
      depositType: 'fixed',
      depositValue: 9000,
      depositCents: 4000,
    });
  });

  it('rejects a deposit under the card minimum', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: true,
        membershipCovered: false,
        depositType: 'fixed',
        depositValue: 25,
        totalCents: 20000,
      })
    ).toEqual({
      ok: false,
      error: 'The deposit must be at least $0.50.',
    });
  });

  it('rejects a missing shop deposit amount', () => {
    expect(
      resolveOwnerCreateDepositAmount({
        requireDeposit: true,
        membershipCovered: false,
        depositType: 'fixed',
        depositValue: 0,
        totalCents: 20000,
      })
    ).toEqual({
      ok: false,
      error: 'Set a deposit amount in Payments before requiring a deposit.',
    });
  });
});
