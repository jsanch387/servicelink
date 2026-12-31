export type AvailabilityBookingCanceledPayload = {
  businessName: string;
  serviceName: string;
  /** YYYY-MM-DD */
  scheduledDate: string;
  /** HH:mm or HH:mm:ss */
  startTime: string;
  depositResolution?: 'refunded' | 'kept' | null;
  depositAmountLabel?: string | null;
  refundPending?: boolean;
};

export type SendAvailabilityBookingCanceledResult =
  | { sent: true }
  | { sent: false; error: string };
