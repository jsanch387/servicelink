import type { AppointmentHubModel } from '../types';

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
