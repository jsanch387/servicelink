import { describe, expect, it } from 'vitest';
import {
  issueWebsiteEmbedBookingToken,
  readWebsiteEmbedBookingClaim,
  signWebsiteEmbedBooking,
  verifyWebsiteEmbedBooking,
} from '../server/websiteEmbedBookingToken';

const SECRET = 'test-service-role-secret';

describe('website embed booking token', () => {
  it('signs and verifies the shop slug and install mode', () => {
    const token = signWebsiteEmbedBooking({
      businessSlug: 'Sunday-Auto',
      mode: 'popup',
      secret: SECRET,
      now: 1_000,
    });
    expect(token).toBeTruthy();
    expect(
      verifyWebsiteEmbedBooking({
        token,
        businessSlug: 'sunday-auto',
        secret: SECRET,
        now: 1_000,
      })
    ).toEqual({ ok: true, mode: 'popup' });
  });

  it('rejects a token for another shop, a forged signature, and an expired token', () => {
    const token = signWebsiteEmbedBooking({
      businessSlug: 'sunday-auto',
      mode: 'inline',
      secret: SECRET,
      now: 1_000,
    });
    expect(
      verifyWebsiteEmbedBooking({
        token,
        businessSlug: 'other-shop',
        secret: SECRET,
        now: 1_000,
      }).ok
    ).toBe(false);
    expect(
      verifyWebsiteEmbedBooking({
        token: `${token}x`,
        businessSlug: 'sunday-auto',
        secret: SECRET,
        now: 1_000,
      }).ok
    ).toBe(false);
    expect(
      verifyWebsiteEmbedBooking({
        token,
        businessSlug: 'sunday-auto',
        secret: SECRET,
        now: 1_000 + 25 * 60 * 60 * 1000,
      }).ok
    ).toBe(false);
  });

  it('treats a missing token as a normal booking and a bad token as invalid', () => {
    expect(
      readWebsiteEmbedBookingClaim({
        token: undefined,
        businessSlug: 'sunday-auto',
        secret: SECRET,
      })
    ).toEqual({ status: 'absent' });
    expect(
      readWebsiteEmbedBookingClaim({
        token: 'not-a-token',
        businessSlug: 'sunday-auto',
        secret: SECRET,
      })
    ).toEqual({ status: 'invalid' });
  });

  it('issues a token only for the website booking flag', () => {
    expect(
      issueWebsiteEmbedBookingToken({
        businessSlug: 'sunday-auto',
        embed: '0',
        mode: 'popup',
        secret: SECRET,
      })
    ).toBeNull();
    const token = issueWebsiteEmbedBookingToken({
      businessSlug: 'sunday-auto',
      embed: '1',
      mode: 'floating',
      secret: SECRET,
    });
    expect(
      verifyWebsiteEmbedBooking({
        token,
        businessSlug: 'sunday-auto',
        secret: SECRET,
      })
    ).toEqual({ ok: true, mode: 'floating' });
  });
});
