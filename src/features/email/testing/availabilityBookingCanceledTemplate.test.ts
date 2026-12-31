import {
  buildAvailabilityBookingCanceledHtml,
  buildAvailabilityBookingCanceledPlainText,
  getAvailabilityBookingCanceledSubject,
} from '@/features/email/availability-booking-canceled/availabilityBookingCanceledTemplate';
import { describe, expect, it } from 'vitest';

const payload = {
  businessName: 'Urban Detailing',
  serviceName: 'Maintenance Shine',
  scheduledDate: '2026-08-20',
  startTime: '14:30',
};

describe('availability booking canceled email', () => {
  it('uses a clear customer subject', () => {
    expect(getAvailabilityBookingCanceledSubject('Urban Detailing')).toBe(
      'Your appointment with Urban Detailing was canceled'
    );
  });

  it('keeps HTML copy short and includes visit details', () => {
    const html = buildAvailabilityBookingCanceledHtml(payload);
    expect(html).toContain('Appointment canceled');
    expect(html).toContain(
      'Your appointment with Urban Detailing was canceled.'
    );
    expect(html).toContain('Maintenance Shine');
    expect(html).toContain('2:30 PM');
    expect(html).toContain('Sent for Urban Detailing via ServiceLink');
  });

  it('matches plain text', () => {
    const text = buildAvailabilityBookingCanceledPlainText(payload);
    expect(text).toContain('Appointment canceled');
    expect(text).toContain(
      'Your appointment with Urban Detailing was canceled.'
    );
    expect(text).not.toContain('Hi Jose');
    expect(text).toContain('Service: Maintenance Shine');
  });

  it('says when the deposit will be refunded', () => {
    const text = buildAvailabilityBookingCanceledPlainText({
      ...payload,
      depositResolution: 'refunded',
      depositAmountLabel: '$50.00',
    });
    expect(text).toContain('Your $50.00 deposit will be refunded.');
    expect(text).not.toContain('original payment method');
    expect(text).not.toContain('contact them to rebook');
  });
});
