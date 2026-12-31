import {
  buildJobCompletedInvoiceEmailHtml,
  buildJobCompletedInvoiceEmailPlainText,
  getJobCompletedInvoiceEmailSubject,
} from '@/features/email/job-completed/jobCompletedInvoiceTemplate';
import { describe, expect, it } from 'vitest';

const basePayload = {
  businessName: 'Urban Detailing',
  customerName: 'Walter T',
  invoiceUrl: 'https://example.com/i/abc123',
  includeReviewHint: false,
  serviceName: 'Full detail',
  scheduledDate: '2026-07-05',
  startTime: '14:30:00',
  totalCents: 12000,
};

describe('getJobCompletedInvoiceEmailSubject', () => {
  it('includes business name', () => {
    expect(getJobCompletedInvoiceEmailSubject('Urban Detailing')).toBe(
      'Your appointment with Urban Detailing is complete'
    );
  });
});

describe('buildJobCompletedInvoiceEmailHtml', () => {
  it('uses shared layout with appointment CTA (no ServiceLink header mark)', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      hubUrl: 'https://myservicelink.app/a/AbCdEfGh1234',
    });
    expect(html).toContain('Thanks for your visit');
    expect(html).toContain('Your appointment is complete.');
    expect(html).not.toContain('Hi Walter');
    expect(html).toContain('https://myservicelink.app/a/AbCdEfGh1234');
    expect(html).toContain('View appointment');
    expect(html).not.toContain('View receipt');
    expect(html).not.toContain('https://example.com/i/abc123');
    expect(html).toContain('Visit summary');
    expect(html).toContain('Full detail');
    expect(html).toContain('$120.00');
    expect(html).not.toContain('>ServiceLink</span>');
    expect(html).toContain('ServiceLink'); // footer copyright
    expect(html).not.toContain('I would appreciate');
  });

  it('escapes HTML in the business name', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      customerName: '<script>',
      businessName: 'Biz & Co',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('Biz &amp; Co');
    expect(html).not.toContain('Biz & Co');
  });

  it('keeps a single appointment button even when a review is eligible', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      hubUrl: 'https://myservicelink.app/a/AbCdEfGh1234',
      includeReviewHint: true,
      reviewUrl: 'https://example.com/review/tok',
    });
    expect(html).toContain('View appointment');
    expect(html).toContain('https://myservicelink.app/a/AbCdEfGh1234');
    expect(html).not.toContain('Leave a review');
    expect(html).not.toContain('https://example.com/review/tok');
    expect(html).not.toContain('Enjoyed your visit?');
  });

  it('falls back to the receipt link when no hub URL is available', () => {
    const html = buildJobCompletedInvoiceEmailHtml(basePayload);
    expect(html).toContain('View receipt');
    expect(html).toContain('https://example.com/i/abc123');
    expect(html).not.toContain('Leave a review');
  });

  it('multi-job receipt lists jobs and keeps View appointment CTA', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      hubUrl: 'https://myservicelink.app/a/AbCdEfGh1234',
      serviceName: '2 jobs',
      totalCents: 390_10,
      subtotalCents: 430_00,
      discount: {
        label: 'Summer Sale — 10% off',
        discountCents: 39_90,
      },
      jobs: [
        {
          serviceName: 'Signature Shinee',
          servicePriceOptionLabel: 'SUV',
          servicePriceCents: 210_00,
          durationMinutes: 150,
          customerVehicleYear: '2016',
          customerVehicleMake: 'Chevy',
          customerVehicleModel: 'Cruze',
          selectedAddOns: [{ name: 'Pet hair removal', priceCents: 20_00 }],
        },
        {
          serviceName: 'Signature Shinee',
          servicePriceOptionLabel: 'SUV',
          servicePriceCents: 200_00,
          durationMinutes: 60,
        },
      ],
    });
    expect(html).toContain('Jobs');
    expect(html).toContain('Pricing');
    expect(html).toContain('Signature Shinee');
    expect(html).toContain('SUV');
    expect(html).toContain('2016 Chevy Cruze');
    expect(html).toContain('Pet hair removal');
    expect(html).toContain('$210.00');
    expect(html).toContain('$200.00');
    expect(html).toContain('$20.00');
    expect(html).toContain('Subtotal');
    expect(html).toContain('$430.00');
    expect(html).toContain('Summer Sale — 10% off');
    expect(html).toContain('-$39.90');
    expect(html).toContain('$390.10');
    expect(html).toContain('View appointment');
    expect(html).toContain('Your appointment is complete.');
    expect(html).not.toContain('>Service<');
  });

  it('uses singular job copy for a one-job receipt', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      jobs: [
        {
          serviceName: 'Full detail',
          servicePriceCents: 120_00,
          durationMinutes: 120,
        },
      ],
    });
    expect(html).toContain('Your appointment is complete.');
    expect(html).not.toContain('1 job');
    expect(html).not.toContain('Hi Walter');
  });

  it('omits sale line when no discount', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      jobs: [
        {
          serviceName: 'Basic wash',
          servicePriceCents: 40_00,
          durationMinutes: 45,
        },
      ],
      totalCents: 40_00,
      subtotalCents: 40_00,
      discount: null,
    });
    expect(html).toContain('Pricing');
    expect(html).toContain('$40.00');
    expect(html).not.toContain('Subtotal');
    expect(html).not.toContain('Summer Sale');
  });

  it('omits vehicle and option when not provided on a job', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      jobs: [
        {
          serviceName: 'Basic wash',
          servicePriceCents: 40_00,
          durationMinutes: 45,
        },
      ],
    });
    expect(html).toContain('Basic wash');
    expect(html).toContain('$40.00');
    expect(html).not.toContain('Vehicle');
    expect(html).not.toContain('SUV');
  });

  it('shows the tip under the visit total and the charged amount', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      totalCents: 10000,
      tipCents: 2000,
    });
    expect(html).toContain('Total');
    expect(html).toContain('$100.00');
    expect(html).toContain('Tip');
    expect(html).toContain('$20.00');
    expect(html).toContain('Amount paid');
    expect(html).toContain('$120.00');

    const text = buildJobCompletedInvoiceEmailPlainText({
      ...basePayload,
      totalCents: 10000,
      tipCents: 2000,
    });
    expect(text).toContain('Total: $100.00');
    expect(text).toContain('Tip: $20.00');
    expect(text).toContain('Amount paid: $120.00');
  });

  it('leaves a receipt with no tip unchanged', () => {
    const html = buildJobCompletedInvoiceEmailHtml(basePayload);
    expect(html).toContain('$120.00');
    expect(html).not.toContain('>Tip<');
    expect(html).not.toContain('Amount paid');
  });

  it('uses membership copy instead of a $0.00 total', () => {
    const html = buildJobCompletedInvoiceEmailHtml({
      ...basePayload,
      serviceName: 'Super Maintenance',
      totalCents: 0,
      subtotalCents: 0,
      coveredByMembership: true,
    });
    expect(html).toContain('Covered by membership');
    expect(html).toContain('No extra charge for this visit.');
    expect(html).toContain('Payment');
    expect(html).not.toContain('$0.00');
  });
});

describe('buildJobCompletedInvoiceEmailPlainText', () => {
  it('includes the appointment hub URL and visit details', () => {
    const text = buildJobCompletedInvoiceEmailPlainText({
      ...basePayload,
      hubUrl: 'https://myservicelink.app/a/AbCdEfGh1234',
      includeReviewHint: true,
      reviewUrl: 'https://example.com/review/tok',
    });
    expect(text).toContain('https://myservicelink.app/a/AbCdEfGh1234');
    expect(text).toContain('View appointment:');
    expect(text).toContain('Full detail');
    expect(text).not.toContain('https://example.com/i/abc123');
    expect(text).not.toContain('https://example.com/review/tok');
    expect(text).toContain('Your appointment is complete.');
    expect(text).not.toContain('Hi Walter T');
  });
});
