import { describe, expect, it } from 'vitest';
import {
  completeMoneyInputToCents,
  draftWebCompleteLine,
  resolveWebCompleteCollection,
} from '@/features/availability/booking/dashboard/utils/resolveWebCompleteCollection';

describe('completeMoneyInputToCents', () => {
  it('reads dollars and cents', () => {
    expect(completeMoneyInputToCents('')).toBe(0);
    expect(completeMoneyInputToCents('10')).toBe(1000);
    expect(completeMoneyInputToCents('10.5')).toBe(1050);
    expect(completeMoneyInputToCents('10.50')).toBe(1050);
    expect(completeMoneyInputToCents('0.01')).toBe(1);
  });
});

describe('resolveWebCompleteCollection', () => {
  it('adds a fee, subtracts a discount, and keeps the tip on top', () => {
    expect(
      resolveWebCompleteCollection({
        balanceCents: 8755,
        lines: [
          { kind: 'fee', label: 'Pet hair', amountCents: 500 },
          { kind: 'discount', label: 'Loyalty', amountCents: 200 },
        ],
        tipCents: 1000,
      })
    ).toMatchObject({
      jobDueCents: 9055,
      collectCents: 10055,
      error: null,
    });
  });

  it('rejects a discount larger than the balance plus any fee', () => {
    expect(
      resolveWebCompleteCollection({
        balanceCents: 15000,
        lines: [{ kind: 'discount', label: 'Too much', amountCents: 15001 }],
        tipCents: 0,
      }).error
    ).toBe("Discount can't be more than the balance.");
  });

  it('allows a discount that pays the balance down to zero', () => {
    expect(
      resolveWebCompleteCollection({
        balanceCents: 15000,
        lines: [{ kind: 'discount', label: 'Loyalty', amountCents: 15000 }],
        tipCents: 0,
      })
    ).toMatchObject({ jobDueCents: 0, collectCents: 0, error: null });
  });
});

describe('draftWebCompleteLine', () => {
  it('requires a name and an amount for a fee', () => {
    expect(
      draftWebCompleteLine({
        kind: 'fee',
        label: '   ',
        amountRaw: '20',
        balanceCents: 15000,
        lines: [],
      })
    ).toEqual({ error: 'Enter a name.' });
    expect(
      draftWebCompleteLine({
        kind: 'fee',
        label: 'Pet hair',
        amountRaw: '',
        balanceCents: 15000,
        lines: [],
      })
    ).toEqual({ error: 'Enter an amount.' });
  });

  it('keeps a trimmed name with the amount', () => {
    expect(
      draftWebCompleteLine({
        kind: 'fee',
        label: '  Pet hair  ',
        amountRaw: '20',
        balanceCents: 15000,
        lines: [],
      })
    ).toEqual({ kind: 'fee', label: 'Pet hair', amountCents: 2000 });
  });

  it('does not add a discount larger than the balance', () => {
    expect(
      draftWebCompleteLine({
        kind: 'discount',
        label: 'Too much',
        amountRaw: '200',
        balanceCents: 15000,
        lines: [],
      }).error
    ).toBe("Discount can't be more than the balance.");
  });

  it('adds a tip without a name', () => {
    expect(
      draftWebCompleteLine({
        kind: 'tip',
        label: '',
        amountRaw: '5',
        balanceCents: 15000,
        lines: [],
      })
    ).toEqual({ kind: 'tip', amountCents: 500 });
  });
});
