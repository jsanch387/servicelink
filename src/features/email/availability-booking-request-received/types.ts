export type AvailabilityBookingRequestReceivedPayload = {
  businessName: string;
  customerName: string | null;
  serviceName: string;
  /** YYYY-MM-DD */
  scheduledDate: string;
  /** HH:mm or HH:mm:ss */
  startTime: string;
  /** Public appointment hub URL so the customer can follow the request. */
  hubUrl?: string | null;
};

export type SendAvailabilityBookingRequestReceivedResult =
  | { sent: true }
  | { sent: false; error: string };
