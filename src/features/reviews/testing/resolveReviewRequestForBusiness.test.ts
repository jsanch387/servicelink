import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getReviewRequestDestinationMock,
  fetchGoogleLocationReviewLinkMock,
  ensureReviewInviteRecordIfEligibleMock,
} = vi.hoisted(() => ({
  getReviewRequestDestinationMock: vi.fn(),
  fetchGoogleLocationReviewLinkMock: vi.fn(),
  ensureReviewInviteRecordIfEligibleMock: vi.fn(),
}));

vi.mock('../server/reviewRequestDestination', () => ({
  getReviewRequestDestination: getReviewRequestDestinationMock,
  DEFAULT_REVIEW_REQUEST_DESTINATION: 'servicelink',
  parseReviewRequestDestination: (value: unknown) =>
    value === 'google' ? 'google' : 'servicelink',
}));

vi.mock(
  '@/features/reviews/google-connect/server/fetchGoogleLocationReviewLink',
  () => ({
    fetchGoogleLocationReviewLink: fetchGoogleLocationReviewLinkMock,
  })
);

vi.mock('../server/ensureReviewInviteRecordIfEligible', () => ({
  ensureReviewInviteRecordIfEligible: ensureReviewInviteRecordIfEligibleMock,
}));

vi.mock('@/features/email/services/resendClient', () => ({
  getAppBaseUrl: () => 'https://app.example',
}));

import {
  resolveReviewRequestForBusiness,
  tryResolveGoogleReviewRequestUrl,
} from '../server/resolveReviewRequestForBusiness';

describe('tryResolveGoogleReviewRequestUrl', () => {
  beforeEach(() => {
    getReviewRequestDestinationMock.mockReset();
    fetchGoogleLocationReviewLinkMock.mockReset();
  });

  it('returns null when destination is servicelink', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'servicelink',
    });

    await expect(tryResolveGoogleReviewRequestUrl('biz-1')).resolves.toBeNull();
    expect(fetchGoogleLocationReviewLinkMock).not.toHaveBeenCalled();
  });

  it('returns the Google URL when destination is google and link exists', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'google',
    });
    fetchGoogleLocationReviewLinkMock.mockResolvedValue({
      ok: true,
      link: {
        reviewUrl: 'https://search.google.com/local/writereview?placeid=abc',
        placeId: 'abc',
        mapsUri: null,
        locationName: 'locations/1',
      },
    });

    await expect(tryResolveGoogleReviewRequestUrl('biz-1')).resolves.toBe(
      'https://search.google.com/local/writereview?placeid=abc'
    );
  });

  it('returns null when Google is preferred but the link is missing', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'google',
    });
    fetchGoogleLocationReviewLinkMock.mockResolvedValue({
      ok: true,
      link: {
        reviewUrl: null,
        placeId: null,
        mapsUri: null,
        locationName: null,
      },
    });

    await expect(tryResolveGoogleReviewRequestUrl('biz-1')).resolves.toBeNull();
  });

  it('returns null when Google fetch fails', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'google',
    });
    fetchGoogleLocationReviewLinkMock.mockResolvedValue({
      ok: false,
      status: 401,
      error: 'expired',
    });

    await expect(tryResolveGoogleReviewRequestUrl('biz-1')).resolves.toBeNull();
  });
});

describe('resolveReviewRequestForBusiness', () => {
  beforeEach(() => {
    getReviewRequestDestinationMock.mockReset();
    fetchGoogleLocationReviewLinkMock.mockReset();
    ensureReviewInviteRecordIfEligibleMock.mockReset();
  });

  it('returns a Google URL without minting an invite', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'google',
    });
    fetchGoogleLocationReviewLinkMock.mockResolvedValue({
      ok: true,
      link: {
        reviewUrl: 'https://g.page/r/xyz',
        placeId: 'xyz',
        mapsUri: null,
        locationName: 'locations/1',
      },
    });

    const result = await resolveReviewRequestForBusiness({} as never, {
      businessId: 'biz-1',
      customerId: 'cust-1',
      bookingId: 'booking-1',
    });

    expect(result).toEqual({
      ok: true,
      skipped: false,
      kind: 'google',
      destination: 'google',
      url: 'https://g.page/r/xyz',
    });
    expect(ensureReviewInviteRecordIfEligibleMock).not.toHaveBeenCalled();
  });

  it('falls back to ServiceLink mint when Google is preferred but unavailable', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'google',
    });
    fetchGoogleLocationReviewLinkMock.mockResolvedValue({
      ok: false,
      status: 502,
      error: 'down',
    });
    ensureReviewInviteRecordIfEligibleMock.mockResolvedValue({
      ok: true,
      skipped: false,
      inviteId: 'inv-1',
      rawReviewToken: 'tok-abc',
      reusedExisting: false,
    });

    const result = await resolveReviewRequestForBusiness({} as never, {
      businessId: 'biz-1',
      customerId: 'cust-1',
      bookingId: 'booking-1',
    });

    expect(result).toEqual({
      ok: true,
      skipped: false,
      kind: 'servicelink',
      destination: 'servicelink',
      url: 'https://app.example/review/tok-abc',
      inviteId: 'inv-1',
      rawReviewToken: 'tok-abc',
      reusedExisting: false,
    });
  });

  it('mints ServiceLink when destination is servicelink', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'servicelink',
    });
    ensureReviewInviteRecordIfEligibleMock.mockResolvedValue({
      ok: true,
      skipped: false,
      inviteId: 'inv-2',
      rawReviewToken: 'tok-2',
      reusedExisting: true,
    });

    const result = await resolveReviewRequestForBusiness({} as never, {
      businessId: 'biz-1',
      customerId: 'cust-1',
      bookingId: 'booking-1',
    });

    expect(result).toMatchObject({
      ok: true,
      skipped: false,
      kind: 'servicelink',
      inviteId: 'inv-2',
      reusedExisting: true,
    });
    expect(fetchGoogleLocationReviewLinkMock).not.toHaveBeenCalled();
  });

  it('propagates invite skip reasons', async () => {
    getReviewRequestDestinationMock.mockResolvedValue({
      ok: true,
      destination: 'servicelink',
    });
    ensureReviewInviteRecordIfEligibleMock.mockResolvedValue({
      ok: true,
      skipped: true,
      reason: 'customer_already_reviewed',
    });

    const result = await resolveReviewRequestForBusiness({} as never, {
      businessId: 'biz-1',
      customerId: 'cust-1',
      bookingId: 'booking-1',
    });

    expect(result).toEqual({
      ok: true,
      skipped: true,
      reason: 'customer_already_reviewed',
      destination: 'servicelink',
    });
  });
});
