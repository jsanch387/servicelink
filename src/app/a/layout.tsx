import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Appointment',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f2f0eb',
};

export default function PublicAppointmentHubLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <style>{`html, body { background: #f2f0eb; }`}</style>
      <div className="min-h-dvh bg-[#f2f0eb] text-[#0f0f0f]">{children}</div>
    </>
  );
}
