function icsLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadAppointmentHubCalendar(input: {
  title: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  location: string;
  businessName: string;
}) {
  const [year, month, day] = input.scheduledDate.split('-').map(Number);
  const [hours, minutes] = input.startTime.split(':').map(Number);
  if (!year || !month || !day) return;

  const start = new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0);
  const end = new Date(
    start.getTime() + Math.max(input.durationMinutes, 30) * 60_000
  );
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ServiceLink//Appointment//EN',
    'BEGIN:VEVENT',
    `DTSTART:${icsLocal(start)}`,
    `DTEND:${icsLocal(end)}`,
    `SUMMARY:${icsText(`${input.title} · ${input.businessName}`)}`,
    `LOCATION:${icsText(input.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const file = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'appointment.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
