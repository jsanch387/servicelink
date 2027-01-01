import { beforeEach, describe, expect, it, vi } from 'vitest';

import { notifyOwnerAppointmentDepositPaid } from '../server/notifyOwnerAppointmentDepositPaid';

vi.mock('@/features/push/server/sendExpoPushToUser', () => ({
  sendExpoPushToUser: vi.fn(async () => undefined),
}));

import { sendExpoPushToUser } from '@/features/push/server/sendExpoPushToUser';

function makeSupabase(insertError: { code: string } | null = null) {
  const inserts: Record<string, unknown>[] = [];
  const from = vi.fn((table: string) => {
    if (table === 'notifications') {
      return {
        insert: vi.fn(async (row: Record<string, unknown>) => {
          inserts.push(row);
          return { error: insertError };
        }),
      };
    }

    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { customer_name: 'Alex Rivera' },
              error: null,
            }),
          }),
          maybeSingle: vi.fn().mockResolvedValue({
            data: { profile_id: 'user_1' },
            error: null,
          }),
        }),
      }),
    };
  });

  return { supabase: { from } as never, inserts };
}

describe('notifyOwnerAppointmentDepositPaid', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('writes one in-app notice and sends one push', async () => {
    const { supabase, inserts } = makeSupabase();

    await notifyOwnerAppointmentDepositPaid(supabase, {
      businessId: 'biz_1',
      bookingId: 'book_1',
      depositCents: 5000,
    });

    expect(inserts[0]).toMatchObject({
      user_id: 'user_1',
      type: 'appointment_deposit_paid',
      reference_type: 'booking',
      reference_id: 'book_1',
      title: 'Deposit paid',
      body: 'Alex Rivera · $50.00',
      dedupe_key: 'appointment_deposit_paid:book_1',
    });
    expect(sendExpoPushToUser).toHaveBeenCalledWith(
      supabase,
      expect.objectContaining({
        userId: 'user_1',
        title: 'Deposit paid',
        body: 'Alex Rivera · $50.00',
        data: { reference_type: 'booking', reference_id: 'book_1' },
      })
    );
  });

  it('does not push again when the notice already exists', async () => {
    const { supabase } = makeSupabase({ code: '23505' });

    await notifyOwnerAppointmentDepositPaid(supabase, {
      businessId: 'biz_1',
      bookingId: 'book_1',
      depositCents: 5000,
    });

    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });
});
