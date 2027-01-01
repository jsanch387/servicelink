import {
  reviewFormIntro,
  reviewPageSubtitle,
} from '../public/copy/publicReviewCopy';
import { describe, expect, it } from 'vitest';

describe('publicReviewCopy', () => {
  it('subtitle speaks from the business', () => {
    expect(reviewPageSubtitle('Black Label Auto')).toContain(
      'Black Label Auto would love to hear'
    );
  });

  it('intro stays short and skips the customer name and service', () => {
    const intro = reviewFormIntro({
      businessName: 'Black Label Auto',
    });
    expect(intro).toBe(
      "Thanks for choosing Black Label Auto. We'd love to hear how it went."
    );
    expect(intro).not.toContain('Hey');
    expect(intro).not.toContain('Full detail');
  });
});
