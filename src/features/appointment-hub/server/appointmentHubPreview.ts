import type { AppointmentHubModel, AppointmentHubPreviewState } from '../types';
import { APPOINTMENT_HUB_PREVIEW_STATES } from '../types';

export function parseAppointmentHubPreviewState(
  value: string | null | undefined
): AppointmentHubPreviewState | null {
  const raw = value?.trim().toLowerCase() ?? '';
  return (APPOINTMENT_HUB_PREVIEW_STATES as readonly string[]).includes(raw)
    ? (raw as AppointmentHubPreviewState)
    : null;
}

export function isAppointmentHubPreviewEnabled(): boolean {
  return process.env.NODE_ENV === 'development';
}

export function mockAppointmentHubModel(): AppointmentHubModel {
  return {
    businessName: 'Black Label Detailing',
    businessSlug: 'black-label-detailing',
    businessPhone: '8284030395',
    bookingStatus: 'confirmed',
    jobStatus: 'not_started',
    workFinished: false,
    scheduledDate: '2026-12-22',
    startTime: '09:00',
    durationMinutes: 150,
    jobStartedAt: null,
    locationKind: 'mobile',
    locationTitle: 'At your address',
    locationDetail: 'Daytona, FL',
    jobs: [
      {
        name: 'Signature Shine',
        detail: 'SUV',
        priceCents: 21000,
        vehicleLine: '2017 Toyota Camry',
        addOns: [
          { name: 'Windshield rain repellent', priceCents: 7500 },
          { name: 'Engine bay steam & dress', priceCents: 6500 },
        ],
      },
    ],
    vehicleLine: '2017 Toyota Camry',
    payment: {
      subtotalCents: 35000,
      discountCents: 3500,
      discountLabel: 'Summer Sale · 10% off',
      totalCents: 32288,
      paidCents: 0,
      remainingCents: 32288,
      depositCents: 0,
      taxCents: 788,
      tipCents: 0,
      closeoutLines: [],
      statusLabel: 'Pay at appointment',
      note: null,
      methodLabel: null,
    },
    receiptPath: null,
    invoicePath: null,
    invoiceDue: false,
    reviewKind: 'servicelink',
    googleReviewUrl: null,
    reviewSubmitted: false,
  };
}

export function applyAppointmentHubPreview(
  model: AppointmentHubModel,
  preview: AppointmentHubPreviewState
): AppointmentHubModel {
  const next = {
    ...model,
    payment: { ...model.payment },
    jobs: model.jobs.map(job => ({
      ...job,
      addOns: job.addOns.map(addOn => ({ ...addOn })),
    })),
  };

  if (preview === 'requested') {
    next.bookingStatus = 'requested';
    next.jobStatus = 'not_started';
    next.workFinished = false;
    return next;
  }

  if (preview === 'confirmed') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'not_started';
    next.workFinished = false;
    return next;
  }

  if (preview === 'deposit_due') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'not_started';
    next.workFinished = false;
    next.payment.depositCents = 8000;
    next.payment.paidCents = 0;
    next.payment.remainingCents = next.payment.totalCents;
    next.payment.statusLabel = 'Deposit due';
    next.payment.note = 'Pay the deposit to hold this appointment.';
    return next;
  }

  if (preview === 'deposit_paid') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'not_started';
    next.workFinished = false;
    next.payment.depositCents = 8000;
    next.payment.paidCents = 8000;
    next.payment.remainingCents = next.payment.totalCents - 8000;
    next.payment.statusLabel = 'Deposit paid';
    next.payment.note = 'Pay the remaining balance at your appointment.';
    next.payment.methodLabel = 'Card';
    return next;
  }

  if (preview === 'on_the_way') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'on_the_way';
    next.workFinished = false;
    return next;
  }

  if (preview === 'in_progress') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'in_progress';
    next.workFinished = false;
    next.jobStartedAt = new Date(Date.now() - 20 * 60_000).toISOString();
    return next;
  }

  if (preview === 'finished') {
    next.bookingStatus = 'confirmed';
    next.jobStatus = 'in_progress';
    next.workFinished = true;
    return next;
  }

  if (preview === 'cancelled') {
    next.bookingStatus = 'cancelled';
    next.jobStatus = 'not_started';
    next.workFinished = false;
    return next;
  }

  next.bookingStatus = 'completed';
  next.jobStatus = 'completed';
  next.workFinished = true;
  next.receiptPath = next.receiptPath ?? '/r/preview';
  next.payment.closeoutLines = [
    { kind: 'fee', label: 'Extra dirty', amountCents: 5000 },
  ];
  next.payment.totalCents += 5000;
  next.payment.remainingCents += 5000;

  if (preview === 'complete_due') {
    next.payment.paidCents = 0;
    next.payment.remainingCents = next.payment.totalCents;
    next.payment.depositCents = 0;
    next.payment.statusLabel = 'Due';
    next.payment.note = null;
    next.invoiceDue = false;
    next.invoicePath = null;
    return next;
  }

  if (preview === 'complete_balance') {
    next.payment.depositCents = 8000;
    next.payment.paidCents = 8000;
    next.payment.remainingCents = next.payment.totalCents - 8000;
    next.payment.statusLabel = 'Balance due';
    next.payment.note = 'Pay the remaining balance.';
    next.payment.methodLabel = 'Card';
    next.invoiceDue = false;
    next.invoicePath = null;
    return next;
  }

  next.payment.paidCents = next.payment.totalCents;
  next.payment.remainingCents = 0;
  next.payment.tipCents = 500;
  next.payment.statusLabel = 'Paid';
  next.payment.note = null;
  next.payment.methodLabel = 'Card';
  next.invoiceDue = false;
  next.reviewSubmitted = false;
  if (preview === 'complete_google') {
    next.reviewKind = 'google';
    next.googleReviewUrl =
      'https://search.google.com/local/writereview?placeid=preview';
    return next;
  }
  next.reviewKind = 'servicelink';
  next.googleReviewUrl = null;
  return next;
}
