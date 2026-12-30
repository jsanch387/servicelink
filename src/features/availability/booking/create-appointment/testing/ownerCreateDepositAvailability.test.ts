import { describe, expect, it } from 'vitest';
import {
  ownerCreateDepositLockMessage,
  ownerCreateDepositLockReason,
} from '@/features/availability/booking/utils/ownerCreateDepositAvailability';

const ready = {
  hasProAccess: true,
  paymentsEnabled: true,
  stripeReady: true,
  depositsEnabled: true,
  depositValue: 2500,
};

describe('ownerCreateDepositLockReason', () => {
  it('unlocks when Pro, card payments, and deposits are ready', () => {
    expect(ownerCreateDepositLockReason(ready)).toBeNull();
  });

  it('locks free-tier shops first', () => {
    expect(
      ownerCreateDepositLockReason({ ...ready, hasProAccess: false })
    ).toBe('pro');
    expect(ownerCreateDepositLockMessage('pro')).toBe('Deposits are on Pro.');
    expect(ownerCreateDepositLockMessage('deposits')).toBe('Turn on deposits.');
  });

  it('locks when card payments or Stripe are not ready', () => {
    expect(
      ownerCreateDepositLockReason({ ...ready, paymentsEnabled: false })
    ).toBe('payments');
    expect(ownerCreateDepositLockReason({ ...ready, stripeReady: false })).toBe(
      'payments'
    );
  });

  it('locks when deposits are off or the amount is missing', () => {
    expect(
      ownerCreateDepositLockReason({ ...ready, depositsEnabled: false })
    ).toBe('deposits');
    expect(ownerCreateDepositLockReason({ ...ready, depositValue: 0 })).toBe(
      'amount'
    );
  });
});
