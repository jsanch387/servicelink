/**
 * Loading state for Bookings page.
 * Matches the live chrome: List/Calendar toggle, filters, New appointment, content.
 */

import { CalendarListSkeleton } from '@/features/availability/booking/dashboard/calendar/CalendarSkeletons';

function Pulse({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-white/10 ${className}`} />;
}

export default function BookingsLoading() {
  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-x-hidden text-white">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[96rem] px-4 py-6 sm:px-5 sm:py-8 lg:px-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex h-10 w-fit items-center rounded-[10px] border border-white/15 bg-white/[0.03] p-0.5"
              aria-hidden
            >
              <Pulse className="h-8 w-[4.5rem] rounded-[8px]" />
              <Pulse className="h-8 w-[4.5rem] rounded-[8px] bg-transparent" />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Pulse className="h-9 w-28 rounded-[10px]" />
              <Pulse className="h-9 w-36 rounded-[10px]" />
            </div>
          </div>
          <CalendarListSkeleton />
        </div>
      </div>
    </main>
  );
}
