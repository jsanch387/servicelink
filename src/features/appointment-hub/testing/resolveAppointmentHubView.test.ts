import { describe, expect, it } from 'vitest';
import { mockAppointmentHubModel } from '../server/appointmentHubPreview';
import { formatAppointmentHubConfirmedHeadline } from '../utils/formatAppointmentHubDisplay';
import { resolveAppointmentHubView } from '../utils/resolveAppointmentHubView';

describe('resolveAppointmentHubView', () => {
  it('leads a confirmed visit with calendar, not payment', () => {
    const view = resolveAppointmentHubView(mockAppointmentHubModel());
    expect(view.headline).toBe(
      formatAppointmentHubConfirmedHeadline('2026-12-22')
    );
    expect(view.showCalendar).toBe(true);
    expect(view.showCancel).toBe(true);
    expect(view.primaryAction).toBeNull();
  });

  it('keeps the paid hub as a thank-you page with review and receipt', () => {
    const model = {
      ...mockAppointmentHubModel(),
      bookingStatus: 'completed' as const,
      jobStatus: 'completed' as const,
      workFinished: true,
      receiptPath: '/r/abc123',
      payment: {
        ...mockAppointmentHubModel().payment,
        paidCents: 32288,
        remainingCents: 0,
        depositCents: 0,
        statusLabel: 'Paid',
        note: null,
      },
    };
    const view = resolveAppointmentHubView(model);
    expect(view.headline).toBe('All done. Thank you!');
    expect(view.showReview).toBe(true);
    expect(view.reviewKind).toBe('servicelink');
    expect(view.primaryAction).toBeNull();
    expect(view.footerAction).toEqual({
      kind: 'receipt',
      label: 'View receipt',
      href: '/r/abc123',
    });
  });

  it('sends a Google-destination shop to a Google review CTA', () => {
    const model = {
      ...mockAppointmentHubModel(),
      bookingStatus: 'completed' as const,
      jobStatus: 'completed' as const,
      workFinished: true,
      receiptPath: '/r/abc123',
      reviewKind: 'google' as const,
      googleReviewUrl:
        'https://search.google.com/local/writereview?placeid=abc',
      payment: {
        ...mockAppointmentHubModel().payment,
        paidCents: 32288,
        remainingCents: 0,
        depositCents: 0,
        statusLabel: 'Paid',
        note: null,
      },
    };
    const view = resolveAppointmentHubView(model);
    expect(view.reviewKind).toBe('google');
    expect(view.primaryAction).toEqual({
      kind: 'review',
      label: 'Leave a review',
      href: 'https://search.google.com/local/writereview?placeid=abc',
    });
  });

  it('shows the remaining balance after complete without a pay button', () => {
    const model = {
      ...mockAppointmentHubModel(),
      bookingStatus: 'completed' as const,
      jobStatus: 'completed' as const,
      receiptPath: '/r/abc123',
    };
    const view = resolveAppointmentHubView(model);
    expect(view.headline).toBe('Your appointment is complete');
    expect(view.statusTone).toBe('success');
    expect(view.showAmountDue).toBe(true);
    expect(view.dueCents).toBe(32288);
    expect(view.primaryAction).toBeNull();
    expect(view.footerAction?.kind).toBe('receipt');
  });

  it('keeps pay off the finished screen even when money is still due', () => {
    const model = {
      ...mockAppointmentHubModel(),
      workFinished: true,
      jobStatus: 'in_progress' as const,
    };
    const view = resolveAppointmentHubView(model);
    expect(view.headline).toBe('Your service is finished');
    expect(view.showAmountDue).toBe(true);
    expect(view.dueCents).toBe(32288);
    expect(view.primaryAction).toBeNull();
  });

  it('sends a completed unpaid invoice to the bill instead of a hub checkout', () => {
    const model = {
      ...mockAppointmentHubModel(),
      bookingStatus: 'completed' as const,
      jobStatus: 'completed' as const,
      receiptPath: '/r/abc123',
      invoiceDue: true,
      invoicePath: '/b/inv123',
    };
    const view = resolveAppointmentHubView(model);
    expect(view.showAmountDue).toBe(true);
    expect(view.primaryAction).toEqual({
      kind: 'invoice',
      label: 'Pay invoice',
      href: '/b/inv123',
    });
  });

  it('asks for a deposit on a confirmed visit that still needs one', () => {
    const model = {
      ...mockAppointmentHubModel(),
      payment: {
        ...mockAppointmentHubModel().payment,
        depositCents: 8000,
        paidCents: 0,
        remainingCents: 32288,
        statusLabel: 'Deposit due',
      },
    };
    const view = resolveAppointmentHubView(model);
    expect(view.showAmountDue).toBe(true);
    expect(view.dueLabel).toBe('Deposit due');
    expect(view.dueCents).toBe(8000);
    expect(view.primaryAction).toEqual({
      kind: 'pay',
      label: 'Pay deposit',
      href: null,
    });
    expect(view.secondaryAction?.kind).toBe('calendar');
    expect(view.showCalendar).toBe(false);
  });

  it('keeps calendar first after a deposit is paid', () => {
    const model = {
      ...mockAppointmentHubModel(),
      payment: {
        ...mockAppointmentHubModel().payment,
        depositCents: 8000,
        paidCents: 8000,
        remainingCents: 24288,
        statusLabel: 'Deposit paid',
      },
    };
    const view = resolveAppointmentHubView(model);
    expect(view.showCalendar).toBe(true);
    expect(view.showAmountDue).toBe(false);
    expect(view.primaryAction).toBeNull();
  });

  it('shows the remaining balance after a deposit without a hub pay button', () => {
    const model = {
      ...mockAppointmentHubModel(),
      bookingStatus: 'completed' as const,
      jobStatus: 'completed' as const,
      receiptPath: '/r/abc123',
      payment: {
        ...mockAppointmentHubModel().payment,
        depositCents: 8000,
        paidCents: 8000,
        remainingCents: 24288,
        statusLabel: 'Balance due',
      },
    };
    const view = resolveAppointmentHubView(model);
    expect(view.showAmountDue).toBe(true);
    expect(view.dueLabel).toBe('Amount due');
    expect(view.dueCents).toBe(24288);
    expect(view.primaryAction).toBeNull();
  });
});
