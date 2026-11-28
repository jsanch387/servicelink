import { describe, expect, it } from 'vitest';
import {
  customerAlreadyReviewedForBooking,
  willSendReviewInviteOnBookingComplete,
  type ReviewInviteEligibilityContext,
} from '../server/reviewInviteEligibility';

function emptyContext(
  overrides: Partial<ReviewInviteEligibilityContext> = {}
): ReviewInviteEligibilityContext {
  return {
    destination: 'servicelink',
    googleConnected: false,
    reviewedCustomerIds: new Set(),
    pendingInviteCustomerIds: new Set(),
    bookingIdsWithInvite: new Set(),
    ...overrides,
  };
}

describe('willSendReviewInviteOnBookingComplete', () => {
  it('returns true when booking is eligible', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        emptyContext()
      )
    ).toBe(true);
  });

  it('returns false when customer already reviewed', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        {
          ...emptyContext(),
          reviewedCustomerIds: new Set(['cust-1']),
        }
      )
    ).toBe(false);
  });

  it('returns true when customer has a pending invite from an earlier visit', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        {
          ...emptyContext(),
          pendingInviteCustomerIds: new Set(['cust-1']),
        }
      )
    ).toBe(true);
  });

  it('returns false when booking already has an invite', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        {
          ...emptyContext(),
          bookingIdsWithInvite: new Set(['booking-1']),
        }
      )
    ).toBe(false);
  });

  it('returns true with only a phone (no email) — SMS-first', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: '',
          customer_phone: '5807545207',
        },
        emptyContext()
      )
    ).toBe(true);
  });

  it('returns false when there is no phone and no email', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: '',
          customer_phone: null,
        },
        emptyContext()
      )
    ).toBe(false);
  });

  it('google destination: true when connected even with ServiceLink review', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        emptyContext({
          destination: 'google',
          googleConnected: true,
          reviewedCustomerIds: new Set(['cust-1']),
          bookingIdsWithInvite: new Set(['booking-1']),
        })
      )
    ).toBe(true);
  });

  it('google destination: false when disconnected', () => {
    expect(
      willSendReviewInviteOnBookingComplete(
        {
          id: 'booking-1',
          customer_id: 'cust-1',
          customer_email: 'jane@example.com',
        },
        emptyContext({
          destination: 'google',
          googleConnected: false,
        })
      )
    ).toBe(false);
  });
});

describe('customerAlreadyReviewedForBooking', () => {
  it('returns true when customer has a review', () => {
    expect(
      customerAlreadyReviewedForBooking(
        { customer_id: 'cust-1' },
        {
          ...emptyContext(),
          reviewedCustomerIds: new Set(['cust-1']),
        }
      )
    ).toBe(true);
  });

  it('returns false when customer has no review', () => {
    expect(
      customerAlreadyReviewedForBooking(
        { customer_id: 'cust-1' },
        emptyContext()
      )
    ).toBe(false);
  });

  it('returns false for google destination even with a ServiceLink review', () => {
    expect(
      customerAlreadyReviewedForBooking(
        { customer_id: 'cust-1' },
        emptyContext({
          destination: 'google',
          googleConnected: true,
          reviewedCustomerIds: new Set(['cust-1']),
        })
      )
    ).toBe(false);
  });
});
