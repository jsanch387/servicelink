import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardAccessContext } from '@/features/team/types/dashboardAccess';
import { loadOwnerBookingDisplay } from '../server/loadOwnerBookingDisplay';
import { hydrateBookingRowsForDisplay } from '../server/hydrateBookingRowsForDisplay';

vi.mock('../server/hydrateBookingRowsForDisplay', () => ({
  hydrateBookingRowsForDisplay: vi.fn(),
}));

const ownerActor: DashboardAccessContext = {
  userId: 'owner-1',
  businessId: 'biz-1',
  isOwner: true,
  role: 'owner',
  permissions: ['bookings.read', 'bookings.readAll', 'bookings.write'],
};

function supabaseWithBooking(row: Record<string, unknown> | null) {
  return {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }),
          }),
        }),
      }),
    })),
  } as never;
}

describe('loadOwnerBookingDisplay', () => {
  beforeEach(() => {
    vi.mocked(hydrateBookingRowsForDisplay).mockReset();
  });

  it('returns the hydrated booking with payment', async () => {
    vi.mocked(hydrateBookingRowsForDisplay).mockResolvedValue([
      {
        id: 'book-1',
        payment: { paidOnlineAmountCents: 1000 },
      } as never,
    ]);

    const result = await loadOwnerBookingDisplay(
      supabaseWithBooking({
        id: 'book-1',
        business_id: 'biz-1',
        assigned_user_id: null,
      }),
      { businessId: 'biz-1', bookingId: 'book-1', actor: ownerActor }
    );

    expect(result).toEqual({
      ok: true,
      booking: { id: 'book-1', payment: { paidOnlineAmountCents: 1000 } },
    });
  });

  it('hides a booking a member is not assigned to', async () => {
    const result = await loadOwnerBookingDisplay(
      supabaseWithBooking({
        id: 'book-1',
        business_id: 'biz-1',
        assigned_user_id: 'other-user',
      }),
      {
        businessId: 'biz-1',
        bookingId: 'book-1',
        actor: {
          userId: 'member-1',
          businessId: 'biz-1',
          isOwner: false,
          role: 'member',
          permissions: ['bookings.read'],
        } satisfies DashboardAccessContext,
      }
    );

    expect(result).toEqual({
      ok: false,
      httpStatus: 404,
      error: 'Booking not found',
    });
    expect(hydrateBookingRowsForDisplay).not.toHaveBeenCalled();
  });
});
