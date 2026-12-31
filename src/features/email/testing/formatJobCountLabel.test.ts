import { formatJobCountLabel } from '@/features/email/utils/formatJobCountLabel';
import { describe, expect, it } from 'vitest';

describe('formatJobCountLabel', () => {
  it('uses singular for one job and plural otherwise', () => {
    expect(formatJobCountLabel(1)).toBe('1 job');
    expect(formatJobCountLabel(2)).toBe('2 jobs');
    expect(formatJobCountLabel(0)).toBe('0 jobs');
  });
});
