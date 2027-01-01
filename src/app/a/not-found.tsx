import { AppointmentHubNotFound } from '@/features/appointment-hub/components/AppointmentHubNotFound';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Appointment link unavailable',
  robots: { index: false, follow: false },
};

export default function PublicAppointmentHubNotFound() {
  return <AppointmentHubNotFound />;
}
