import { POST as bookingConnectionToken } from '@/app/api/availability/bookings/[id]/tap-to-pay/connection-token/route';
import { POST as bookingClientEvent } from '@/app/api/availability/bookings/[id]/tap-to-pay/client-event/route';
import { POST as bookingIntent } from '@/app/api/availability/bookings/[id]/tap-to-pay/intent/route';
import { GET as readiness } from '@/app/api/availability/tap-to-pay/readiness/route';
import { POST as merchantConnectionToken } from '@/app/api/payments/tap-to-pay/connection-token/route';
import { POST as merchantIntent } from '@/app/api/payments/tap-to-pay/intent/route';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getAuthenticatedUserMock, connectionRateLimit, intentRateLimit } =
  vi.hoisted(() => ({
    getAuthenticatedUserMock: vi.fn(),
    connectionRateLimit: vi.fn(),
    intentRateLimit: vi.fn(),
  }));

vi.mock('@/libs/api/getAuthenticatedUser', () => ({
  getAuthenticatedUser: (...args: unknown[]) =>
    getAuthenticatedUserMock(...args),
}));

vi.mock('@/server/rateLimit/ownerTapToPayRateLimit', () => ({
  assertOwnerTapToPayConnectionTokenRateLimits: (...args: unknown[]) =>
    connectionRateLimit(...args),
  assertOwnerTapToPayIntentRateLimits: (...args: unknown[]) =>
    intentRateLimit(...args),
  TAP_TO_PAY_RATE_LIMIT_ERROR:
    'Too many Tap to Pay requests. Please wait a moment and try again.',
}));

vi.mock('@/libs/stripe', () => ({
  getStripeConnectClient: () => ({
    terminal: {
      locations: {
        retrieve: vi.fn().mockResolvedValue({ id: 'tml_shop' }),
        create: vi.fn().mockResolvedValue({ id: 'tml_shop' }),
      },
      connectionTokens: {
        create: vi.fn().mockResolvedValue({ secret: 'pst_test_secret' }),
      },
    },
    paymentIntents: {
      create: vi.fn().mockResolvedValue({
        id: 'pi_member',
        client_secret: 'pi_member_secret',
        status: 'requires_payment_method',
        on_behalf_of: null,
        transfer_data: null,
      }),
      retrieve: vi.fn().mockResolvedValue({
        id: 'pi_member',
        status: 'requires_payment_method',
        on_behalf_of: null,
        transfer_data: null,
      }),
      cancel: vi.fn().mockResolvedValue({}),
    },
  }),
  getStripePlatform: () => ({
    accounts: { retrieve: vi.fn().mockResolvedValue({ id: 'acct_shop' }) },
    paymentIntents: {
      retrieve: vi.fn().mockRejectedValue(new Error('not on platform')),
    },
  }),
}));

type Row = Record<string, unknown>;

const BUSINESS = {
  id: 'biz-1',
  profile_id: 'owner-1',
  business_name: 'Acme Detail',
  service_area: 'Austin, TX',
};

const ASSIGNED_BOOKING = {
  id: 'booking-assigned',
  business_id: 'biz-1',
  assigned_user_id: 'member-1',
  status: 'confirmed',
  job_status: 'in_progress',
  work_handoff_status: 'notified',
  service_price_cents: 10000,
  addon_details: [],
  job_details: null,
  discount_source: null,
  discount_type: null,
  discount_value: null,
  discount_cents: null,
};

const OTHER_BOOKING = {
  ...ASSIGNED_BOOKING,
  id: 'booking-other',
  assigned_user_id: 'other-user',
};

const PAYMENT_ACCOUNT = {
  business_id: 'biz-1',
  stripe_account_id: 'acct_shop',
  stripe_terminal_location_id: 'tml_shop',
  charges_enabled: true,
  onboarding_status: 'complete',
};

const ASSIGNED_PAYMENT = {
  booking_id: 'booking-assigned',
  paid_online_amount_cents: 2000,
  currency: 'usd',
  tax_cents: 0,
  tax_rate_bps: 0,
};

function createTableClient(tables: Record<string, Row[]>, userId: string) {
  return {
    auth: {
      getUser: async () => ({
        data: { user: { id: userId } },
        error: null,
      }),
    },
    from(table: string) {
      const filters: Array<{ column: string; value: unknown }> = [];
      const matching = () =>
        (tables[table] ?? []).filter(row =>
          filters.every(filter => row[filter.column] === filter.value)
        );
      const chain: Record<string, unknown> = {};
      const self = () => chain;
      chain.select = self;
      chain.order = self;
      chain.limit = self;
      chain.is = self;
      chain.neq = self;
      chain.in = self;
      chain.eq = (column: string, value: unknown) => {
        filters.push({ column, value });
        return chain;
      };
      chain.maybeSingle = async () => ({
        data: matching()[0] ?? null,
        error: null,
      });
      chain.single = async () => {
        const row = matching()[0];
        if (!row) return { data: null, error: { message: 'not found' } };
        return { data: row, error: null };
      };
      chain.insert = async () => ({ error: null, data: null });
      chain.update = () => ({
        eq: async () => ({ error: null, data: null }),
      });
      chain.then = (
        resolve: (value: unknown) => unknown,
        reject?: (reason: unknown) => unknown
      ) =>
        Promise.resolve({ data: matching(), error: null }).then(
          resolve,
          reject
        );
      return chain;
    },
  };
}

const userTables: Record<string, Row[]> = {
  business_profiles: [BUSINESS],
  business_members: [
    {
      user_id: 'member-1',
      business_id: 'biz-1',
      role: 'member',
      status: 'active',
    },
    {
      user_id: 'removed-1',
      business_id: 'biz-1',
      role: 'member',
      status: 'removed',
    },
  ],
  bookings: [ASSIGNED_BOOKING, OTHER_BOOKING],
};

const adminTables: Record<string, Row[]> = {
  payment_accounts: [PAYMENT_ACCOUNT],
  booking_payments: [ASSIGNED_PAYMENT],
  booking_tap_to_pay_intents: [],
};

let adminClient: ReturnType<typeof createTableClient>;

vi.mock('@/libs/supabase/admin', () => ({
  createSupabaseAdminClient: () => adminClient,
}));

function signIn(userId: string) {
  const userClient = createTableClient(userTables, userId);
  getAuthenticatedUserMock.mockResolvedValue({
    user: { id: userId },
    supabase: userClient,
  });
}

function post(url: string, body: unknown = {}) {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    },
    body: JSON.stringify(body),
  });
}

function bookingParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('member Tap to Pay access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectionRateLimit.mockResolvedValue({ ok: true });
    intentRateLimit.mockResolvedValue({ ok: true });
    adminClient = createTableClient(adminTables, 'service');
    adminTables.payment_accounts = [{ ...PAYMENT_ACCOUNT }];
  });

  it('lets an active member collect on an assigned booking', async () => {
    signIn('member-1');

    const tokenResponse = await bookingConnectionToken(
      post(
        'http://localhost/api/availability/bookings/booking-assigned/tap-to-pay/connection-token'
      ),
      bookingParams('booking-assigned')
    );
    expect(tokenResponse.status).toBe(200);
    const tokenJson = await tokenResponse.json();
    expect(tokenJson).toMatchObject({
      success: true,
      secret: 'pst_test_secret',
      stripeAccountId: 'acct_shop',
      terminalLocationId: 'tml_shop',
    });
    expect(connectionRateLimit).toHaveBeenCalledWith(
      expect.any(NextRequest),
      'member-1'
    );

    const intentResponse = await bookingIntent(
      post(
        'http://localhost/api/availability/bookings/booking-assigned/tap-to-pay/intent',
        { sessionFees: [], tipCents: 0 }
      ),
      bookingParams('booking-assigned')
    );
    expect(intentResponse.status).toBe(200);
    const intentJson = await intentResponse.json();
    expect(intentJson).toMatchObject({
      success: true,
      paymentIntentId: 'pi_member',
      clientSecret: 'pi_member_secret',
      amountCents: 8000,
      stripeAccountId: 'acct_shop',
      terminalLocationId: 'tml_shop',
      merchantDisplayName: 'Acme Detail',
    });
    expect(intentRateLimit).toHaveBeenCalledWith(
      expect.any(NextRequest),
      'member-1'
    );
  });

  it('returns 404 when the booking is not assigned to the member', async () => {
    signIn('member-1');

    const tokenResponse = await bookingConnectionToken(
      post(
        'http://localhost/api/availability/bookings/booking-other/tap-to-pay/connection-token'
      ),
      bookingParams('booking-other')
    );
    expect(tokenResponse.status).toBe(404);

    const intentResponse = await bookingIntent(
      post(
        'http://localhost/api/availability/bookings/booking-other/tap-to-pay/intent',
        {}
      ),
      bookingParams('booking-other')
    );
    expect(intentResponse.status).toBe(404);

    const eventResponse = await bookingClientEvent(
      post(
        'http://localhost/api/availability/bookings/booking-other/tap-to-pay/client-event',
        { outcome: 'failure' }
      ),
      bookingParams('booking-other')
    );
    expect(eventResponse.status).toBe(404);
    const eventJson = await eventResponse.json();
    expect(eventJson.error).toBe('Booking not found');
  });

  it('rejects a removed member', async () => {
    signIn('removed-1');
    const response = await bookingConnectionToken(
      post(
        'http://localhost/api/availability/bookings/booking-assigned/tap-to-pay/connection-token'
      ),
      bookingParams('booking-assigned')
    );
    expect([403, 404]).toContain(response.status);
  });

  it('rejects someone who is not on the shop', async () => {
    signIn('stranger-1');
    const response = await bookingIntent(
      post(
        'http://localhost/api/availability/bookings/booking-assigned/tap-to-pay/intent',
        {}
      ),
      bookingParams('booking-assigned')
    );
    expect([403, 404]).toContain(response.status);
  });

  it('keeps walk-up merchant routes owner-only', async () => {
    signIn('member-1');

    const tokenResponse = await merchantConnectionToken(
      post('http://localhost/api/payments/tap-to-pay/connection-token', {})
    );
    expect(tokenResponse.status).toBe(404);
    const tokenJson = await tokenResponse.json();
    expect(tokenJson.error).toBe('Business profile not found');

    const intentResponse = await merchantIntent(
      post('http://localhost/api/payments/tap-to-pay/intent', {
        amountCents: 2500,
      })
    );
    expect(intentResponse.status).toBe(404);
    const intentJson = await intentResponse.json();
    expect(intentJson.error).toBe('Business profile not found');
  });

  it('reports readiness for the owner and an active member, and rejects outsiders', async () => {
    signIn('owner-1');
    const ownerResponse = await readiness(
      new NextRequest('http://localhost/api/availability/tap-to-pay/readiness')
    );
    expect(ownerResponse.status).toBe(200);
    const ownerJson = await ownerResponse.json();
    expect(ownerJson).toEqual({
      ready: true,
      stripeAccountId: 'acct_shop',
      terminalLocationId: 'tml_shop',
      merchantDisplayName: 'Acme Detail',
    });
    expect(ownerJson).not.toHaveProperty('charges_enabled');
    expect(ownerJson).not.toHaveProperty('payouts_enabled');
    expect(ownerJson).not.toHaveProperty('secret');

    signIn('member-1');
    const memberResponse = await readiness(
      new NextRequest('http://localhost/api/availability/tap-to-pay/readiness')
    );
    expect(memberResponse.status).toBe(200);
    expect(await memberResponse.json()).toEqual(ownerJson);

    signIn('stranger-1');
    const outsiderResponse = await readiness(
      new NextRequest('http://localhost/api/availability/tap-to-pay/readiness')
    );
    expect([403, 404]).toContain(outsiderResponse.status);

    signIn('member-1');
    adminTables.payment_accounts = [
      {
        ...PAYMENT_ACCOUNT,
        charges_enabled: false,
        onboarding_status: 'in_progress',
      },
    ];
    adminClient = createTableClient(adminTables, 'service');
    const notReady = await readiness(
      new NextRequest('http://localhost/api/availability/tap-to-pay/readiness')
    );
    expect(notReady.status).toBe(200);
    const notReadyJson = await notReady.json();
    expect(notReadyJson.ready).toBe(false);
    expect(notReadyJson.stripeAccountId).toBe('acct_shop');
    expect(Object.keys(notReadyJson).sort()).toEqual([
      'merchantDisplayName',
      'ready',
      'stripeAccountId',
      'terminalLocationId',
    ]);
  });

  it('still lets the owner collect on a booking assigned to someone else', async () => {
    signIn('owner-1');

    const tokenResponse = await bookingConnectionToken(
      post(
        'http://localhost/api/availability/bookings/booking-other/tap-to-pay/connection-token'
      ),
      bookingParams('booking-other')
    );
    expect(tokenResponse.status).toBe(200);
    expect(connectionRateLimit).toHaveBeenCalledWith(
      expect.any(NextRequest),
      'owner-1'
    );

    const intentResponse = await bookingIntent(
      post(
        'http://localhost/api/availability/bookings/booking-other/tap-to-pay/intent',
        { sessionFees: [] }
      ),
      bookingParams('booking-other')
    );
    expect(intentResponse.status).toBe(200);
    const intentJson = await intentResponse.json();
    expect(intentJson.success).toBe(true);
    expect(intentJson.stripeAccountId).toBe('acct_shop');
    expect(intentJson.amountCents).toBe(10000);
    expect(intentRateLimit).toHaveBeenCalledWith(
      expect.any(NextRequest),
      'owner-1'
    );
  });
});
