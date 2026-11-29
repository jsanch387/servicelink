import { describe, expect, it } from 'vitest';
import {
  JOB_COMPLETED_CLIENT_ERROR,
  parseJobCompletedBody,
} from '@/features/availability/booking/server/parseJobCompletedBody';

describe('parseJobCompletedBody', () => {
  it('accepts minimal job_completed payload', () => {
    const result = parseJobCompletedBody({ action: 'job_completed' });
    expect(result).toEqual({
      ok: true,
      body: { action: 'job_completed', sessionFees: [] },
    });
  });

  it('accepts session fees and session payment', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      sessionFees: [{ label: 'Pet hair', amountCents: 2500 }],
      sessionPayment: { method: 'cash', amountCents: 12000 },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body.sessionFees).toHaveLength(1);
      expect(result.body.sessionPayment).toEqual({
        method: 'cash',
        amountCents: 12000,
      });
    }
  });

  it('rejects invalid sessionFees', () => {
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionFees: [{ label: '', amountCents: 100 }],
      }).ok
    ).toBe(false);
  });

  it('accepts tap_to_pay at parse time; stripePaymentIntentId is validated later', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      sessionPayment: { method: 'tap_to_pay', amountCents: 1000 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body.sessionPayment?.method).toBe('tap_to_pay');
      expect(result.body.sessionPayment?.stripePaymentIntentId).toBeUndefined();
    }
  });

  it('rejects wrong action', () => {
    expect(parseJobCompletedBody({ action: 'work_finished' }).ok).toBe(false);
  });

  it('accepts a door tip included in the collected amount', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 9755 },
      tipCents: 1000,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body.tipCents).toBe(1000);
      expect(result.body.sessionPayment).toEqual({
        method: 'cash',
        amountCents: 9755,
      });
    }
  });

  it('omits tipCents when the phone does not send one', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      sessionPayment: { method: 'payment_app', amountCents: 8755 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body.tipCents).toBeUndefined();
  });

  it('treats an omitted tip and a zero tip as no tip', () => {
    const omitted = parseJobCompletedBody({
      action: 'job_completed',
      sessionPayment: { method: 'cash', amountCents: 8755 },
    });
    const zero = parseJobCompletedBody({
      action: 'job_completed',
      tipCents: 0,
    });
    expect(omitted.ok).toBe(true);
    expect(zero.ok).toBe(true);
    if (omitted.ok) expect(omitted.body.tipCents).toBeUndefined();
    if (zero.ok) expect(zero.body.tipCents).toBeUndefined();
  });

  it('rejects a tip sent without a session payment', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      tipCents: 1000,
    });
    expect(result).toEqual({
      ok: false,
      error: JOB_COMPLETED_CLIENT_ERROR.tipNeedsPayment,
    });
  });

  it('rejects a tip larger than the amount collected', () => {
    const result = parseJobCompletedBody({
      action: 'job_completed',
      sessionPayment: { method: 'other', amountCents: 9755 },
      tipCents: 9756,
    });
    expect(result).toEqual({
      ok: false,
      error: JOB_COMPLETED_CLIENT_ERROR.tipLargerThanCollected,
    });
  });

  it('rejects a tip that is not an integer greater than 0', () => {
    for (const tipCents of [10.5, -1, '1000', null]) {
      expect(
        parseJobCompletedBody({
          action: 'job_completed',
          sessionPayment: { method: 'cash', amountCents: 9755 },
          tipCents,
        })
      ).toEqual({
        ok: false,
        error: JOB_COMPLETED_CLIENT_ERROR.tipNotPositive,
      });
    }
  });

  it('rejects a missing or invalid collected amount', () => {
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'cash' },
      })
    ).toEqual({
      ok: false,
      error: JOB_COMPLETED_CLIENT_ERROR.amountCollected,
    });
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'cash', amountCents: -1 },
      })
    ).toEqual({
      ok: false,
      error: JOB_COMPLETED_CLIENT_ERROR.amountCollected,
    });
  });

  it('rejects a payment method outside cash, payment app, other, and Tap to Pay', () => {
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'card', amountCents: 1000 },
      })
    ).toEqual({ ok: false, error: JOB_COMPLETED_CLIENT_ERROR.method });
  });

  it('allows one million dollars and rejects a cent more', () => {
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'cash', amountCents: 100_000_000 },
      }).ok
    ).toBe(true);
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'cash', amountCents: 100_000_001 },
      })
    ).toEqual({ ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tooLarge });
    expect(
      parseJobCompletedBody({
        action: 'job_completed',
        sessionPayment: { method: 'cash', amountCents: 100_000_000 },
        tipCents: 100_000_001,
      })
    ).toEqual({ ok: false, error: JOB_COMPLETED_CLIENT_ERROR.tooLarge });
  });

  it('rejects a card charge id on cash, payment app, and other', () => {
    for (const method of ['cash', 'payment_app', 'other'] as const) {
      expect(
        parseJobCompletedBody({
          action: 'job_completed',
          sessionPayment: {
            method,
            amountCents: 9755,
            stripePaymentIntentId: 'pi_cash',
          },
          tipCents: 1000,
        })
      ).toEqual({
        ok: false,
        error: JOB_COMPLETED_CLIENT_ERROR.offlineCardCharge,
      });
    }
  });
});
