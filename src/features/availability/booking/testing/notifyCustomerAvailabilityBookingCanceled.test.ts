import { notifyCustomerAvailabilityBookingCanceled } from '@/features/availability/services/notifyCustomerAvailabilityBookingCanceled';
import type { BookingRow } from '@/features/availability/booking/dashboard/utils/mapBookingRowToDisplay';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  '@/features/email/availability-booking-canceled/sendAvailabilityBookingCanceledEmail',
  () => ({
    sendAvailabilityBookingCanceledEmail: vi.fn(),
  })
);

vi.mock('@/features/sms', () => ({
  buildBookingCanceledSms: vi.fn(() => 'Canceled SMS'),
  sendAndRecordSms: vi.fn(),
}));

vi.mock('@/libs/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => ({})),
}));

import { sendAvailabilityBookingCanceledEmail } from '@/features/email/availability-booking-canceled/sendAvailabilityBookingCanceledEmail';
import { buildBookingCanceledSms, sendAndRecordSms } from '@/features/sms';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';

function booking(overrides: Partial<BookingRow> = {}): BookingRow {
  return {
    id: 'booking-1',
    business_id: 'biz-1',
    business_slug: null,
    service_id: null,
    service_name: 'Wash',
    service_price_cents: 5000,
    addon_details: [],
    duration_minutes: 60,
    scheduled_date: '2026-12-30',
    start_time: '12:30:00',
    customer_name: 'Pat',
    customer_email: 'pat@example.com',
    customer_phone: '+15555550100',
    customer_street_address: null,
    customer_unit_apt: null,
    customer_city: null,
    customer_state: null,
    customer_zip: null,
    customer_vehicle_year: null,
    customer_vehicle_make: null,
    customer_vehicle_model: null,
    customer_notes: null,
    customer_id: 'cust-1',
    status: 'cancelled',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function supabaseMock(
  payment: Record<string, unknown> | null = {
    currency: 'usd',
    paid_online_amount_cents: 1000,
    deposit_resolution: 'refunded',
    refunded_amount_cents: 1000,
    refund_status: 'succeeded',
  }
) {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (table === 'business_profiles') {
              return {
                data: {
                  business_name: 'Urban Detailing',
                  business_slug: 'urban',
                },
                error: null,
              };
            }
            return { data: payment, error: null };
          },
        }),
      }),
    }),
  };
}

describe('notifyCustomerAvailabilityBookingCanceled', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(createSupabaseAdminClient).mockReturnValue({} as never);
  });

  it('emails and texts when both contacts exist', async () => {
    vi.mocked(sendAvailabilityBookingCanceledEmail).mockResolvedValue({
      sent: true,
    });
    vi.mocked(sendAndRecordSms).mockResolvedValue({
      sent: true,
      messageId: 'sms-1',
    });

    await notifyCustomerAvailabilityBookingCanceled(
      supabaseMock() as never,
      booking()
    );

    expect(sendAvailabilityBookingCanceledEmail).toHaveBeenCalledWith(
      'pat@example.com',
      expect.objectContaining({
        businessName: 'Urban Detailing',
        depositResolution: 'refunded',
        depositAmountLabel: '$10.00',
      })
    );
    expect(buildBookingCanceledSms).toHaveBeenCalledWith(
      expect.objectContaining({
        businessName: 'Urban Detailing',
        scheduledDate: '2026-12-30',
        startTime: '12:30',
        depositCents: 1000,
        depositResolution: 'refunded',
      })
    );
    expect(sendAndRecordSms).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'booking_canceled',
        bookingId: 'booking-1',
        customerId: 'cust-1',
        to: '+15555550100',
        message: 'Canceled SMS',
        dedupeKey: 'booking-1:booking_canceled',
      })
    );
  });

  it('still texts when the booking has no email', async () => {
    vi.mocked(sendAndRecordSms).mockResolvedValue({
      sent: true,
      messageId: 'sms-1',
    });

    await notifyCustomerAvailabilityBookingCanceled(
      supabaseMock() as never,
      booking({ customer_email: null })
    );

    expect(sendAvailabilityBookingCanceledEmail).not.toHaveBeenCalled();
    expect(sendAndRecordSms).toHaveBeenCalledOnce();
  });
});
