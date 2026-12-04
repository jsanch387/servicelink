import { describe, expect, it, vi } from 'vitest';
import {
  buildInvoiceSnapshot,
  formatBusinessProfileLinkLabel,
  resolveBusinessProfileUrl,
} from '@/features/availability/booking/server/buildInvoiceSnapshot';

vi.mock('@/features/email/services/resendClient', () => ({
  getAppBaseUrl: () => 'https://myservicelink.app',
}));

describe('resolveBusinessProfileUrl', () => {
  it('prefers stored business_link when present', () => {
    expect(
      resolveBusinessProfileUrl({
        businessLink: 'myservicelink.app/black-label-detail',
        businessSlug: 'ignored-slug',
      })
    ).toBe('https://myservicelink.app/black-label-detail');
  });

  it('builds from slug when business_link is missing', () => {
    const url = resolveBusinessProfileUrl({
      businessSlug: 'black-label-detail',
    });
    expect(url).toContain('/black-label-detail');
  });

  it('returns null when no slug or link', () => {
    expect(resolveBusinessProfileUrl({})).toBeNull();
  });
});

describe('formatBusinessProfileLinkLabel', () => {
  it('strips protocol for display', () => {
    expect(
      formatBusinessProfileLinkLabel(
        'https://myservicelink.app/black-label-detail'
      )
    ).toBe('myservicelink.app/black-label-detail');
  });
});

describe('buildInvoiceSnapshot', () => {
  it('builds service, add-on, fee lines and payments with profile URL', () => {
    const snapshot = buildInvoiceSnapshot({
      business: {
        id: 'biz-1',
        name: 'Black Label Detail',
        businessSlug: 'black-label-detail',
      },
      booking: {
        id: 'booking-1',
        service_name: 'Full Interior Detail — Large SUV',
        scheduled_date: '2026-06-18',
        start_time: '14:30:00',
        customer_name: 'Jordan Martinez',
        customer_email: 'jordan@example.com',
        customer_phone: '+15807545207',
        service_price_cents: 12000,
        addon_details: [{ name: 'Odor removal', priceCents: 2500 }],
      },
      sessionFees: [{ label: 'Pet hair removal', amountCents: 2500 }],
      amountDue: {
        serviceCents: 12000,
        addonCents: 2500,
        sessionFeeCents: 2500,
        subtotalCents: 17000,
        discountCents: 0,
        adjustedTotalCents: 17000,
        paidOnlineCents: 5000,
        sessionPayCents: 12000,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'cash',
      reviewRawToken: 'review-token-abc',
    });

    expect(snapshot.business.profileUrl).toBe(
      'https://myservicelink.app/black-label-detail'
    );
    expect(snapshot.booking.serviceName).toBe('Full Interior Detail');
    expect(snapshot.booking.servicePriceOptionLabel).toBe('Large SUV');
    expect(snapshot.lines).toHaveLength(3);
    expect(snapshot.lines[0]).toMatchObject({
      kind: 'service',
      label: 'Full Interior Detail',
      detailLabel: 'Large SUV',
      amountCents: 12000,
    });
    expect(snapshot.payments).toHaveLength(2);
    expect(snapshot.coveredByMembership).toBe(false);
    expect(snapshot.totals.totalCents).toBe(17000);
    expect(snapshot.totals.discountCents).toBe(0);
    expect(snapshot.reviewUrl).toContain('/review/review-token-abc');
  });

  it('prefers an explicit reviewUrl over reviewRawToken', () => {
    const snapshot = buildInvoiceSnapshot({
      business: {
        id: 'biz-1',
        name: 'Black Label Detail',
        businessSlug: 'black-label-detail',
      },
      booking: {
        id: 'booking-1',
        service_name: 'Full Interior Detail',
        scheduled_date: '2026-03-01',
        start_time: '10:00:00',
        customer_name: 'Jane',
        customer_email: 'jane@example.com',
        customer_phone: null,
        service_price_cents: 12000,
        addon_details: [],
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 12000,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 12000,
        discountCents: 0,
        adjustedTotalCents: 12000,
        paidOnlineCents: 0,
        sessionPayCents: 12000,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      reviewRawToken: 'ignored-token',
      reviewUrl: 'https://search.google.com/local/writereview?placeid=abc',
    });

    expect(snapshot.reviewUrl).toBe(
      'https://search.google.com/local/writereview?placeid=abc'
    );
  });

  it('includes a sale/promo discount line after charges', () => {
    const snapshot = buildInvoiceSnapshot({
      business: {
        id: 'biz-1',
        name: 'Black Label Detail',
        businessSlug: 'black-label-detail',
      },
      booking: {
        id: 'booking-2',
        service_name: 'Mobile Detail',
        scheduled_date: '2026-07-14',
        start_time: '10:00:00',
        customer_name: 'Alex Rivera',
        customer_email: 'alex@example.com',
        customer_phone: '+15551234567',
        service_price_cents: 15000,
        addon_details: [],
        discount_label: 'Mobile Sale 2 — $25 off',
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 15000,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 15000,
        discountCents: 2500,
        adjustedTotalCents: 12500,
        paidOnlineCents: 0,
        sessionPayCents: 12500,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'cash',
    });

    expect(snapshot.lines).toEqual([
      {
        kind: 'service',
        label: 'Mobile Detail',
        detailLabel: null,
        amountCents: 15000,
      },
      {
        kind: 'discount',
        label: 'Mobile Sale 2 — $25 off',
        amountCents: 2500,
      },
    ]);
    expect(snapshot.totals).toMatchObject({
      subtotalCents: 15000,
      discountCents: 2500,
      totalCents: 12500,
    });
  });

  it('falls back to Discount label when booking label is missing', () => {
    const snapshot = buildInvoiceSnapshot({
      business: { id: 'biz-1', name: 'Detail Co', businessSlug: 'detail-co' },
      booking: {
        id: 'booking-3',
        service_name: 'Wash',
        scheduled_date: '2026-07-14',
        start_time: '09:00:00',
        customer_name: 'Pat',
        customer_email: null,
        customer_phone: null,
        service_price_cents: 8000,
        addon_details: null,
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 8000,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 8000,
        discountCents: 1000,
        adjustedTotalCents: 7000,
        paidOnlineCents: 0,
        sessionPayCents: 7000,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
    });

    expect(snapshot.lines.at(-1)).toMatchObject({
      kind: 'discount',
      label: 'Discount',
      amountCents: 1000,
    });
  });

  it('builds per-job lines and jobs[] from job_details', () => {
    const snapshot = buildInvoiceSnapshot({
      business: {
        id: 'biz-1',
        name: 'Acme Detail',
        businessSlug: 'acme-detail',
      },
      booking: {
        id: 'booking-mj',
        service_name: 'Signature Shinee — SUV + 1 more',
        scheduled_date: '2026-07-27',
        start_time: '09:00:00',
        customer_name: 'Two Job',
        customer_email: 'test@example.com',
        customer_phone: null,
        service_price_cents: 379_00,
        addon_details: [],
        job_details: [
          {
            serviceId: null,
            serviceName: 'Signature Shinee',
            servicePriceOptionLabel: 'SUV',
            servicePriceCents: 210_00,
            selectedAddOns: [],
            durationMinutes: 150,
            vehicle: { year: '2016', make: 'Chevy', model: 'Cruze' },
          },
          {
            serviceId: null,
            serviceName: 'Custom wash',
            servicePriceOptionLabel: null,
            servicePriceCents: 169_00,
            selectedAddOns: [
              { id: 'a1', name: 'Pet hair removal', priceCents: 20_00 },
            ],
            durationMinutes: 180,
            vehicle: null,
          },
        ],
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 379_00,
        addonCents: 20_00,
        sessionFeeCents: 0,
        subtotalCents: 399_00,
        discountCents: 0,
        adjustedTotalCents: 399_00,
        paidOnlineCents: 0,
        sessionPayCents: 399_00,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'cash',
    });

    expect(snapshot.booking.serviceName).toBe('2 jobs');
    expect(snapshot.booking.servicePriceOptionLabel).toBeNull();
    expect(snapshot.jobs).toHaveLength(2);
    expect(snapshot.jobs?.[0]).toMatchObject({
      serviceName: 'Signature Shinee',
      servicePriceOptionLabel: 'SUV',
      vehicleLabel: '2016 Chevy Cruze',
      servicePriceCents: 210_00,
    });
    expect(snapshot.jobs?.[1]).toMatchObject({
      serviceName: 'Custom wash',
      servicePriceOptionLabel: null,
      vehicleLabel: null,
      addOns: [{ name: 'Pet hair removal', priceCents: 20_00 }],
    });
    expect(snapshot.lines.filter(l => l.kind === 'service')).toHaveLength(2);
    expect(snapshot.lines.filter(l => l.kind === 'addon')).toHaveLength(1);
  });

  it('marks a membership visit as covered with no $0 payment row amount', () => {
    const snapshot = buildInvoiceSnapshot({
      business: { id: 'biz-1', name: 'Test Sub', businessSlug: 'test-sub' },
      booking: {
        id: 'booking-mem',
        service_name: 'Super Maintenance',
        scheduled_date: '2026-08-24',
        start_time: '09:00:00',
        customer_name: 'Mountain Dew',
        customer_email: 'dew@example.com',
        customer_phone: '+15551234567',
        service_price_cents: 0,
        addon_details: [],
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 0,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 0,
        discountCents: 0,
        adjustedTotalCents: 0,
        paidOnlineCents: 0,
        sessionPayCents: 0,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      coveredByMembership: true,
    });

    expect(snapshot.coveredByMembership).toBe(true);
    expect(snapshot.payments).toEqual([
      {
        kind: 'membership',
        label: 'Covered by membership',
        amountCents: 0,
      },
    ]);
    expect(snapshot.totals.totalCents).toBe(0);
  });

  it('lists a payment-time discount as money off, not as a fee', () => {
    const snapshot = buildInvoiceSnapshot({
      business: { id: 'biz-1', name: 'Test', businessSlug: 'test' },
      booking: {
        id: 'booking-discount',
        service_name: 'Wash',
        scheduled_date: '2026-08-24',
        start_time: '09:00:00',
        customer_name: 'Sam',
        customer_email: null,
        customer_phone: null,
        service_price_cents: 18500,
        addon_details: [],
      },
      sessionFees: [
        { kind: 'fee', label: 'Travel', amountCents: 2000 },
        { kind: 'discount', label: 'Deposit', amountCents: 5000 },
      ],
      amountDue: {
        serviceCents: 18500,
        addonCents: 0,
        sessionFeeCents: 2000,
        sessionDiscountCents: 5000,
        subtotalCents: 20500,
        discountCents: 0,
        adjustedTotalCents: 20500,
        paidOnlineCents: 0,
        sessionPayCents: 15500,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'cash',
    });

    expect(snapshot.lines).toEqual(
      expect.arrayContaining([
        { kind: 'session_fee', label: 'Travel', amountCents: 2000 },
        { kind: 'discount', label: 'Deposit', amountCents: 5000 },
      ])
    );
    expect(snapshot.totals.totalCents).toBe(15500);
  });

  it('shows a Tap to Pay tip and the charged amount without changing the visit total', () => {
    const snapshot = buildInvoiceSnapshot({
      business: { id: 'biz-1', name: 'Test', businessSlug: 'test' },
      booking: {
        id: 'booking-tip',
        service_name: 'Wash',
        scheduled_date: '2026-08-24',
        start_time: '09:00:00',
        customer_name: 'Sam',
        customer_email: null,
        customer_phone: null,
        service_price_cents: 10000,
        addon_details: [],
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 10000,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 10000,
        discountCents: 0,
        adjustedTotalCents: 10000,
        paidOnlineCents: 0,
        sessionPayCents: 10000,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'tap_to_pay',
      tipCents: 2000,
    });

    expect(snapshot.totals.totalCents).toBe(10000);
    expect(snapshot.totals.tipCents).toBe(2000);
    expect(snapshot.totals.paidCents).toBe(12000);
    expect(snapshot.payments).toEqual([
      {
        kind: 'session',
        label: 'Paid at visit',
        method: 'tap_to_pay',
        amountCents: 12000,
      },
    ]);
    expect(snapshot.lines.some(line => line.label === 'Tip')).toBe(false);
  });

  it('leaves a snapshot with no tip unchanged', () => {
    const input = {
      business: { id: 'biz-1', name: 'Test', businessSlug: 'test' },
      booking: {
        id: 'booking-no-tip',
        service_name: 'Wash',
        scheduled_date: '2026-08-24',
        start_time: '09:00:00',
        customer_name: 'Sam',
        customer_email: null,
        customer_phone: null,
        service_price_cents: 10000,
        addon_details: [],
      },
      sessionFees: [],
      amountDue: {
        serviceCents: 10000,
        addonCents: 0,
        sessionFeeCents: 0,
        subtotalCents: 10000,
        discountCents: 0,
        adjustedTotalCents: 10000,
        paidOnlineCents: 0,
        sessionPayCents: 10000,
        amountDueCents: 0,
        taxCents: 0,
        taxRateBps: 0,
      },
      sessionPaymentMethod: 'cash' as const,
    };
    const omitted = buildInvoiceSnapshot(input);
    const zero = buildInvoiceSnapshot({ ...input, tipCents: 0 });

    expect(omitted.totals.tipCents).toBeUndefined();
    expect(zero.totals.tipCents).toBeUndefined();
    expect(omitted.totals.totalCents).toBe(10000);
    expect(omitted.totals.paidCents).toBe(10000);
    expect(zero.totals).toEqual(omitted.totals);
    expect(zero.payments).toEqual(omitted.payments);
    expect(zero.lines).toEqual(omitted.lines);
  });
});
