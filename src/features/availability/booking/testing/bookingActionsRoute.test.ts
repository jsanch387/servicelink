import { POST } from '@/app/api/availability/bookings/[id]/actions/route';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getAuthenticatedUserMock,
  assertOwnerSmsSendRateLimitsMock,
  sendAndRecordSmsMock,
  createSupabaseAdminClientMock,
  completeBookingWithSideEffectsMock,
  persistJobCompletedTransactionMock,
  requireBusinessPermissionMock,
} = vi.hoisted(() => ({
  getAuthenticatedUserMock: vi.fn(),
  assertOwnerSmsSendRateLimitsMock: vi.fn(),
  sendAndRecordSmsMock: vi.fn(),
  createSupabaseAdminClientMock: vi.fn(),
  completeBookingWithSideEffectsMock: vi.fn(),
  persistJobCompletedTransactionMock: vi.fn(),
  requireBusinessPermissionMock: vi.fn(),
}));

vi.mock('@/libs/api/getAuthenticatedUser', () => ({
  getAuthenticatedUser: getAuthenticatedUserMock,
}));

vi.mock('@/features/team/server/requireBusinessPermission', () => ({
  requireBusinessPermission: (...args: unknown[]) =>
    requireBusinessPermissionMock(...args),
}));

vi.mock('@/server/rateLimit/ownerSmsSendRateLimit', () => ({
  assertOwnerSmsSendRateLimits: assertOwnerSmsSendRateLimitsMock,
}));

vi.mock('@/libs/supabase/admin', () => ({
  createSupabaseAdminClient: createSupabaseAdminClientMock,
}));

vi.mock(
  '@/features/availability/services/completeBookingWithSideEffects',
  () => ({
    completeBookingWithSideEffects: completeBookingWithSideEffectsMock,
  })
);

vi.mock(
  '@/features/availability/booking/server/persistJobCompletedTransaction',
  () => ({
    persistJobCompletedTransaction: persistJobCompletedTransactionMock,
  })
);

// Keep the real registry + message builders; only the send orchestrator is mocked.
vi.mock('@/features/sms', async importOriginal => {
  const actual = await importOriginal<typeof import('@/features/sms')>();
  return { ...actual, sendAndRecordSms: sendAndRecordSmsMock };
});

interface BookingRow {
  id: string;
  business_id: string;
  status: string | null;
  job_status: string | null;
  work_handoff_status?: string | null;
  customer_phone: string | null;
}

let latestTransition: { job_status: string } | null = { job_status: 'unset' };
let adminUpdatePayloads: Record<string, unknown>[] = [];

interface SupabaseConfig {
  business?: { id: string; business_name: string | null } | null;
  booking?: BookingRow | null;
  bookingPayments?: { paid_online_amount_cents: number | null } | null;
  /** Row returned by the race-safe job_status UPDATE (null = race lost). */
  transition?: { job_status: string } | null;
  /** Row returned by the work_handoff_status UPDATE (null = race lost). */
  handoffTransition?: { work_handoff_status: string } | null;
  /** Refetch after lost handoff race (idempotent duplicate). */
  handoffAfterRace?: { work_handoff_status: string | null } | null;
}

function makeSupabase(config: SupabaseConfig) {
  const transition =
    'transition' in config ? config.transition : { job_status: 'unset' };
  latestTransition = transition;
  const handoffTransition =
    'handoffTransition' in config
      ? config.handoffTransition
      : { work_handoff_status: 'notified' };
  let bookingsSelectCount = 0;
  return {
    from: vi.fn((table: string) => {
      if (table === 'business_profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: config.business ?? null,
                  error: config.business ? null : { message: 'not found' },
                }),
            }),
          }),
        };
      }
      if (table === 'booking_payments') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: config.bookingPayments ?? null,
                  error: null,
                }),
            }),
          }),
        };
      }
      // bookings: SELECT, job_status UPDATE, or work_handoff UPDATE
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () => {
              bookingsSelectCount += 1;
              if (
                bookingsSelectCount > 1 &&
                'handoffAfterRace' in config &&
                config.handoffAfterRace
              ) {
                return Promise.resolve({
                  data: config.handoffAfterRace,
                  error: null,
                });
              }
              return Promise.resolve({
                data: config.booking ?? null,
                error: null,
              });
            },
          }),
        }),
        update: (payload: Record<string, unknown>) => {
          if ('work_handoff_status' in payload) {
            return {
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    is: () => ({
                      select: () => ({
                        maybeSingle: () =>
                          Promise.resolve({
                            data: handoffTransition,
                            error: null,
                          }),
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          if ('job_status' in payload && payload.job_status === 'completed') {
            return {
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    select: () => ({
                      maybeSingle: () =>
                        Promise.resolve({ data: transition, error: null }),
                    }),
                  }),
                }),
              }),
            };
          }
          return {
            eq: () => ({
              eq: () => ({
                in: () => ({
                  select: () => ({
                    maybeSingle: () =>
                      Promise.resolve({ data: transition, error: null }),
                  }),
                }),
              }),
            }),
          };
        },
      };
    }),
  };
}

function authOk(supabase: unknown) {
  return { user: { id: 'owner-1' }, supabase, authMethod: 'bearer' as const };
}

function postRequest(
  action?: string,
  extra?: Record<string, unknown>
): NextRequest {
  const body =
    action === undefined ? undefined : JSON.stringify({ action, ...extra });
  return new NextRequest(
    'http://localhost/api/availability/bookings/booking-1/actions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    }
  );
}

function params(id = 'booking-1') {
  return { params: Promise.resolve({ id }) };
}

const business = { id: 'biz-1', business_name: 'Black Label Detail' };
const baseBooking: BookingRow = {
  id: 'booking-1',
  business_id: 'biz-1',
  status: 'confirmed',
  job_status: 'not_started',
  customer_phone: '5807545207',
};

const inProgressAfterHandoff: BookingRow = {
  ...baseBooking,
  job_status: 'in_progress',
  work_handoff_status: 'notified',
};

beforeEach(() => {
  vi.clearAllMocks();
  latestTransition = { job_status: 'unset' };
  adminUpdatePayloads = [];
  process.env.SMS_OUTBOUND_ENABLED = 'true';
  requireBusinessPermissionMock.mockResolvedValue({
    ok: true,
    businessId: 'biz-1',
    context: {
      userId: 'owner-1',
      businessId: 'biz-1',
      isOwner: true,
      role: 'owner',
      permissions: [],
    },
  });
  assertOwnerSmsSendRateLimitsMock.mockResolvedValue({ ok: true });
  sendAndRecordSmsMock.mockResolvedValue({ sent: true, messageId: 'msg-1' });
  createSupabaseAdminClientMock.mockReturnValue({
    from: () => ({
      select: () => {
        const chain = {
          eq: () => chain,
          limit: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        };
        return chain;
      },
      update: (payload: Record<string, unknown>) => {
        adminUpdatePayloads.push(payload);
        if ('job_started_at' in payload || 'job_finished_at' in payload) {
          const stampChain = {
            eq: () => stampChain,
            is: () => Promise.resolve({ data: null, error: null }),
          };
          return stampChain;
        }
        if ('work_handoff_status' in payload) {
          return {
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    select: () => ({
                      maybeSingle: () =>
                        Promise.resolve({
                          data: { work_handoff_status: 'notified' },
                          error: null,
                        }),
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          eq: () => ({
            eq: () => ({
              in: () => ({
                select: () => ({
                  maybeSingle: () =>
                    Promise.resolve({ data: latestTransition, error: null }),
                }),
              }),
              eq: () => ({
                is: () => ({
                  select: () => ({
                    maybeSingle: () =>
                      Promise.resolve({
                        data: { work_handoff_status: 'notified' },
                        error: null,
                      }),
                  }),
                }),
                select: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          }),
        };
      },
    }),
  });
  completeBookingWithSideEffectsMock.mockResolvedValue({
    booking: { id: 'booking-1', status: 'completed' },
    notification: {
      sms: { sent: true, messageId: 'msg-1', reason: null },
      email: { sent: false, messageId: null, reason: null },
    },
  });
  persistJobCompletedTransactionMock.mockResolvedValue({
    ok: true,
    response: {
      jobStatus: 'completed',
      bookingStatus: 'completed',
      workHandoffStatus: 'notified',
      invoicePublicToken: 'abc123invoice',
      sms: { sent: true, messageId: 'msg-1', reason: null },
      email: { sent: false, messageId: null, reason: null },
    },
  });
});

describe('POST /api/availability/bookings/[id]/actions', () => {
  it('400 when booking id is blank', async () => {
    getAuthenticatedUserMock.mockResolvedValue(authOk(makeSupabase({})));
    const res = await POST(postRequest('on_the_way'), params('   '));
    expect(res.status).toBe(400);
    expect(getAuthenticatedUserMock).not.toHaveBeenCalled();
  });

  it('400 when the action is unknown/missing', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(makeSupabase({ business }))
    );
    const res = await POST(postRequest('teleport'), params());
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.validActions).toEqual(
      expect.arrayContaining([
        'on_the_way',
        'job_started',
        'job_completed',
        'work_finished',
      ])
    );
  });

  it('401 when unauthenticated', async () => {
    getAuthenticatedUserMock.mockResolvedValue({
      error: 'Authentication required',
      status: 401,
      code: 'UNAUTHORIZED',
    });
    const res = await POST(postRequest('on_the_way'), params());
    expect(res.status).toBe(401);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('404 when the business profile is missing', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(makeSupabase({ business: null }))
    );
    const res = await POST(postRequest('on_the_way'), params());
    expect(res.status).toBe(404);
  });

  it('404 when the booking belongs to another business (ownership)', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: { ...baseBooking, business_id: 'other-biz' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    expect(res.status).toBe(404);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('409 when the booking is not confirmed', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: { ...baseBooking, status: 'cancelled' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    expect(res.status).toBe(409);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('409 when already in the target state (idempotent no-op)', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: { ...baseBooking, job_status: 'on_the_way' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.error).toMatch(/already marked on the way/i);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('409 when the transition is not allowed from the current state', async () => {
    // on_the_way is only allowed from not_started; here we are in_progress.
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: { ...baseBooking, job_status: 'in_progress' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.error).toMatch(/currently in progress/i);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('429 when rate limited, with Retry-After header', async () => {
    process.env.SMS_OUTBOUND_ENABLED = 'true';
    assertOwnerSmsSendRateLimitsMock.mockResolvedValue({
      ok: false,
      retryAfterSec: 42,
      reason: 'user',
    });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(makeSupabase({ business, booking: baseBooking }))
    );
    const res = await POST(postRequest('on_the_way'), params());
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
  });

  it('200 success: transitions job_status and sends the SMS with a dedupe key', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: baseBooking,
          transition: { job_status: 'on_the_way' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.action).toBe('on_the_way');
    expect(json.jobStatus).toBe('on_the_way');
    expect(json.sms).toEqual({ sent: true, messageId: 'msg-1' });
    expect(completeBookingWithSideEffectsMock).not.toHaveBeenCalled();
    expect(json.bookingStatus).toBeUndefined();
    expect(sendAndRecordSmsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: 'biz-1',
        bookingId: 'booking-1',
        type: 'on_the_way',
        to: '5807545207',
        dedupeKey: 'booking-1:on_the_way',
      })
    );
  });

  it('200 job_completed transitions job_status AND completes the booking lifecycle + side effects', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: inProgressAfterHandoff,
          bookingPayments: { paid_online_amount_cents: 0 },
          transition: { job_status: 'completed' },
        })
      )
    );
    const res = await POST(postRequest('job_completed'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobStatus).toBe('completed');
    expect(json.workHandoffStatus).toBe('notified');
    expect(json.invoicePublicToken).toBe('abc123invoice');
    expect(persistJobCompletedTransactionMock).toHaveBeenCalledTimes(1);
    expect(completeBookingWithSideEffectsMock).not.toHaveBeenCalled();
    expect(json.bookingStatus).toBe('completed');
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    expect(json.sms).toEqual({ sent: true, messageId: 'msg-1', reason: null });
    expect(json.email).toEqual({ sent: false, messageId: null, reason: null });
  });

  it('200 job_completed from not_started without handoff (no progress steps required)', async () => {
    persistJobCompletedTransactionMock.mockResolvedValue({
      ok: true,
      response: {
        jobStatus: 'completed',
        bookingStatus: 'completed',
        workHandoffStatus: 'skipped',
        invoicePublicToken: 'abc123invoice',
        sms: { sent: true, messageId: 'msg-1', reason: null },
        email: { sent: false, messageId: null, reason: null },
      },
    });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: baseBooking,
          bookingPayments: { paid_online_amount_cents: 0 },
          transition: { job_status: 'completed' },
        })
      )
    );
    const res = await POST(postRequest('job_completed'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobStatus).toBe('completed');
    expect(json.workHandoffStatus).toBe('skipped');
    expect(persistJobCompletedTransactionMock).toHaveBeenCalledTimes(1);
  });

  it('200 job_completed still succeeds (state changed) when both channels fail', async () => {
    persistJobCompletedTransactionMock.mockResolvedValue({
      ok: true,
      response: {
        jobStatus: 'completed',
        bookingStatus: 'completed',
        workHandoffStatus: 'notified',
        invoicePublicToken: 'abc123invoice',
        sms: { sent: false, messageId: null, reason: 'error' },
        email: { sent: false, messageId: null, reason: 'error' },
      },
    });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: inProgressAfterHandoff,
          bookingPayments: { paid_online_amount_cents: 0 },
          transition: { job_status: 'completed' },
        })
      )
    );
    const res = await POST(postRequest('job_completed'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobStatus).toBe('completed');
    expect(json.bookingStatus).toBe('completed');
    expect(persistJobCompletedTransactionMock).toHaveBeenCalledTimes(1);
    expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    expect(json.sms).toEqual({ sent: false, messageId: null, reason: 'error' });
    expect(json.email).toEqual({
      sent: false,
      messageId: null,
      reason: 'error',
    });
  });

  it('200 job_completed emails as fallback when the customer has no phone', async () => {
    persistJobCompletedTransactionMock.mockResolvedValue({
      ok: true,
      response: {
        jobStatus: 'completed',
        bookingStatus: 'completed',
        workHandoffStatus: 'notified',
        invoicePublicToken: 'abc123invoice',
        sms: { sent: false, messageId: null, reason: 'no_phone' },
        email: { sent: true, messageId: 're_xxx', reason: null },
      },
    });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: {
            ...inProgressAfterHandoff,
            customer_phone: null,
          },
          bookingPayments: { paid_online_amount_cents: 0 },
          transition: { job_status: 'completed' },
        })
      )
    );
    const res = await POST(postRequest('job_completed'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.sms).toEqual({
      sent: false,
      messageId: null,
      reason: 'no_phone',
    });
    expect(json.email).toEqual({
      sent: true,
      messageId: 're_xxx',
      reason: null,
    });
    expect(persistJobCompletedTransactionMock).toHaveBeenCalledTimes(1);
  });

  it('200 idempotent when the booking is already completed (no notification)', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: {
            ...inProgressAfterHandoff,
            status: 'completed',
            job_status: 'completed',
          },
        })
      )
    );
    const res = await POST(postRequest('job_completed'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobStatus).toBe('completed');
    expect(json.bookingStatus).toBe('completed');
    expect(json.workHandoffStatus).toBe('notified');
    expect(json.sms).toEqual({
      sent: false,
      messageId: null,
      reason: 'duplicate',
    });
    expect(json.email).toEqual({ sent: false, messageId: null, reason: null });
    expect(persistJobCompletedTransactionMock).not.toHaveBeenCalled();
    expect(assertOwnerSmsSendRateLimitsMock).not.toHaveBeenCalled();
  });

  it('409 when the race-safe transition affects no rows (concurrent update)', async () => {
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(makeSupabase({ business, booking: baseBooking, transition: null }))
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.error).toMatch(/already updated/i);
  });

  it('200 with sms.sent=false when the customer SMS fails (state still changes)', async () => {
    sendAndRecordSmsMock.mockResolvedValue({ sent: false, reason: 'error' });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: baseBooking,
          transition: { job_status: 'on_the_way' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.jobStatus).toBe('on_the_way');
    expect(json.sms).toEqual({ sent: false, reason: 'error' });
    expect(sendAndRecordSmsMock).toHaveBeenCalled();
  });

  it('200 with sms.sent=false when there is no customer phone', async () => {
    sendAndRecordSmsMock.mockResolvedValue({ sent: false, reason: 'no_phone' });
    getAuthenticatedUserMock.mockResolvedValue(
      authOk(
        makeSupabase({
          business,
          booking: { ...baseBooking, customer_phone: null },
          transition: { job_status: 'on_the_way' },
        })
      )
    );
    const res = await POST(postRequest('on_the_way'), params());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.jobStatus).toBe('on_the_way');
    expect(json.sms).toEqual({ sent: false, reason: 'no_phone' });
    expect(sendAndRecordSmsMock).toHaveBeenCalled();
  });

  describe('actual visit duration stamps', () => {
    it('job_started sets job_started_at and does not touch duration_minutes', async () => {
      latestTransition = { job_status: 'in_progress' };
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: { ...baseBooking, job_status: 'on_the_way' },
            transition: { job_status: 'in_progress' },
          })
        )
      );
      const res = await POST(postRequest('job_started'), params());
      expect(res.status).toBe(200);
      expect(adminUpdatePayloads).toEqual(
        expect.arrayContaining([
          { job_status: 'in_progress' },
          expect.objectContaining({
            job_started_at: expect.any(String),
          }),
        ])
      );
      expect(
        adminUpdatePayloads.some(payload => 'duration_minutes' in payload)
      ).toBe(false);
    });

    it('on_the_way does not set job_started_at', async () => {
      latestTransition = { job_status: 'on_the_way' };
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: baseBooking,
            transition: { job_status: 'on_the_way' },
          })
        )
      );
      const res = await POST(postRequest('on_the_way'), params());
      expect(res.status).toBe(200);
      expect(
        adminUpdatePayloads.some(payload => 'job_started_at' in payload)
      ).toBe(false);
    });

    it('second job_started does not stamp again', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: { ...baseBooking, job_status: 'in_progress' },
          })
        )
      );
      const res = await POST(postRequest('job_started'), params());
      expect(res.status).toBe(409);
      expect(
        adminUpdatePayloads.some(payload => 'job_started_at' in payload)
      ).toBe(false);
    });

    it('Done sets job_finished_at once', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: {
              ...baseBooking,
              job_status: 'in_progress',
              work_handoff_status: null,
            },
            handoffTransition: { work_handoff_status: 'notified' },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      expect(res.status).toBe(200);
      expect(adminUpdatePayloads).toEqual(
        expect.arrayContaining([
          { work_handoff_status: 'notified' },
          expect.objectContaining({
            job_finished_at: expect.any(String),
          }),
        ])
      );
    });

    it('Skip sets job_finished_at once', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: {
              ...baseBooking,
              job_status: 'in_progress',
              work_handoff_status: null,
            },
            handoffTransition: { work_handoff_status: 'skipped' },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: false }),
        params()
      );
      expect(res.status).toBe(200);
      expect(adminUpdatePayloads).toEqual(
        expect.arrayContaining([
          { work_handoff_status: 'skipped' },
          expect.objectContaining({
            job_finished_at: expect.any(String),
          }),
        ])
      );
    });

    it('duplicate work_finished does not stamp job_finished_at again', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: {
              ...baseBooking,
              job_status: 'in_progress',
              work_handoff_status: 'notified',
            },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      expect(res.status).toBe(200);
      expect(
        adminUpdatePayloads.some(payload => 'job_finished_at' in payload)
      ).toBe(false);
    });
  });

  describe('work_finished (Done / Skip)', () => {
    const inProgressBooking: BookingRow = {
      ...baseBooking,
      job_status: 'in_progress',
      work_handoff_status: null,
    };

    it('400 when notify is missing', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(makeSupabase({ business }))
      );
      const res = await POST(postRequest('work_finished'), params());
      expect(res.status).toBe(400);
    });

    it('409 when notify true and no sendable phone', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: { ...inProgressBooking, customer_phone: null },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      const json = await res.json();
      expect(res.status).toBe(409);
      expect(json.error).toMatch(/no phone on file/i);
      expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    });

    it('200 Skip: sets skipped without SMS or rate limit', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: inProgressBooking,
            handoffTransition: { work_handoff_status: 'skipped' },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: false }),
        params()
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.workHandoffStatus).toBe('skipped');
      expect(json.jobStatus).toBe('in_progress');
      expect(json.sms).toEqual({
        sent: false,
        messageId: null,
        reason: null,
      });
      expect(assertOwnerSmsSendRateLimitsMock).not.toHaveBeenCalled();
      expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    });

    it('200 Done: sets notified and sends work_finished SMS', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: inProgressBooking,
            handoffTransition: { work_handoff_status: 'notified' },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.action).toBe('work_finished');
      expect(json.workHandoffStatus).toBe('notified');
      expect(json.jobStatus).toBe('in_progress');
      expect(json.sms).toEqual({
        sent: true,
        messageId: 'msg-1',
        reason: null,
      });
      expect(sendAndRecordSmsMock).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'work_finished',
          dedupeKey: 'booking-1:work_finished',
          to: '5807545207',
        })
      );
    });

    it('200 idempotent when handoff already set', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: {
              ...inProgressBooking,
              work_handoff_status: 'notified',
            },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.workHandoffStatus).toBe('notified');
      expect(json.sms.reason).toBe('duplicate');
      expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    });

    it('409 when job is not in progress', async () => {
      getAuthenticatedUserMock.mockResolvedValue(
        authOk(
          makeSupabase({
            business,
            booking: { ...baseBooking, job_status: 'on_the_way' },
          })
        )
      );
      const res = await POST(
        postRequest('work_finished', { notify: true }),
        params()
      );
      expect(res.status).toBe(409);
      expect(sendAndRecordSmsMock).not.toHaveBeenCalled();
    });
  });
});
