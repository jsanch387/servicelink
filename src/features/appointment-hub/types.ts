export const APPOINTMENT_HUB_PREVIEW_STATES = [
  'requested',
  'confirmed',
  'deposit_due',
  'deposit_paid',
  'on_the_way',
  'in_progress',
  'finished',
  'complete',
  'complete_google',
  'complete_due',
  'complete_balance',
  'cancelled',
] as const;

export type AppointmentHubPreviewState =
  (typeof APPOINTMENT_HUB_PREVIEW_STATES)[number];

export type AppointmentHubBookingStatus =
  | 'requested'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'expired';

export type AppointmentHubJobStatus =
  | 'not_started'
  | 'on_the_way'
  | 'in_progress'
  | 'completed';

export type AppointmentHubActionKind =
  | 'calendar'
  | 'pay'
  | 'receipt'
  | 'invoice'
  | 'review';

export interface AppointmentHubAddOn {
  name: string;
  priceCents: number;
}

export interface AppointmentHubCloseoutLine {
  kind: 'fee' | 'discount';
  label: string;
  amountCents: number;
}

export interface AppointmentHubJob {
  name: string;
  detail: string;
  priceCents: number;
  vehicleLine: string | null;
  addOns: AppointmentHubAddOn[];
}

export interface AppointmentHubPayment {
  subtotalCents: number;
  discountCents: number;
  discountLabel: string | null;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  depositCents: number;
  taxCents: number;
  tipCents: number;
  closeoutLines: AppointmentHubCloseoutLine[];
  statusLabel: string;
  note: string | null;
  methodLabel: string | null;
}

export interface AppointmentHubModel {
  businessName: string;
  businessSlug: string | null;
  businessPhone: string | null;
  bookingStatus: AppointmentHubBookingStatus;
  jobStatus: AppointmentHubJobStatus;
  workFinished: boolean;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  jobStartedAt: string | null;
  locationKind: 'shop' | 'mobile';
  locationTitle: string;
  locationDetail: string;
  jobs: AppointmentHubJob[];
  vehicleLine: string | null;
  payment: AppointmentHubPayment;
  receiptPath: string | null;
  invoicePath: string | null;
  invoiceDue: boolean;
  reviewKind: 'servicelink' | 'google' | null;
  googleReviewUrl: string | null;
  reviewSubmitted: boolean;
}

export interface AppointmentHubAction {
  kind: AppointmentHubActionKind;
  label: string;
  href: string | null;
}

export interface AppointmentHubView {
  statusLabel: string;
  statusTone: 'success' | 'info' | 'warning' | 'muted';
  headline: string;
  supporting: string;
  steps: { id: string; label: string; state: 'done' | 'current' | 'todo' }[];
  showSteps: boolean;
  showCalendar: boolean;
  showAmountDue: boolean;
  dueLabel: string;
  dueCents: number;
  showReview: boolean;
  reviewKind: 'servicelink' | 'google' | null;
  showCancel: boolean;
  primaryAction: AppointmentHubAction | null;
  secondaryAction: AppointmentHubAction | null;
  footerAction: AppointmentHubAction | null;
}
