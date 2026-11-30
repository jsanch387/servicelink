/** Shared pulse placeholders for bookings list + calendar loading states. */

function Pulse({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-white/10 ${className}`} />;
}

export function CalendarListSkeleton() {
  return (
    <div aria-hidden>
      <div className="hidden overflow-hidden rounded-lg border border-white/10 bg-white/[0.02] md:block">
        <div className="flex gap-6 border-b border-white/10 px-4 py-3">
          <Pulse className="h-3 w-12 bg-white/[0.08]" />
          <Pulse className="h-3 w-20 bg-white/[0.08]" />
          <Pulse className="h-3 w-24 bg-white/[0.08]" />
          <Pulse className="h-3 w-16 bg-white/[0.08]" />
          <Pulse className="h-3 w-14 bg-white/[0.08]" />
        </div>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-6 border-b border-white/5 px-4 py-3.5 last:border-0"
          >
            <Pulse className="h-4 w-16" />
            <Pulse className="h-4 w-36" />
            <Pulse className="h-4 flex-1" />
            <Pulse className="h-5 w-20 rounded-lg" />
            <Pulse className="h-4 w-4 rounded-full bg-white/[0.08]" />
          </div>
        ))}
      </div>
      <div className="space-y-3 md:hidden">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="animate-pulse space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <Pulse className="h-4 w-24" />
              <Pulse className="h-5 w-20 rounded-lg" />
            </div>
            <Pulse className="h-4 w-40" />
            <Pulse className="h-3 w-28 bg-white/[0.08]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Month grid placeholder inside the calendar card shell. */
export function CalendarMonthSkeleton() {
  return (
    <div aria-hidden>
      <div className="grid grid-cols-7 border-y border-white/[0.08]">
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className="px-2 py-2.5">
            <Pulse className="h-3 w-8 bg-white/[0.08]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 border-l border-white/[0.08]">
        {Array.from({ length: 35 }, (_, index) => (
          <div
            key={index}
            className="min-h-[5.5rem] border-b border-r border-white/[0.08] px-1.5 py-2 sm:min-h-[7.5rem]"
          >
            <Pulse className="mb-2 h-7 w-7 rounded-full bg-white/[0.08]" />
            {index % 4 === 0 ? (
              <div className="space-y-1">
                <Pulse className="h-5 w-full rounded-md bg-white/[0.08]" />
                <Pulse className="h-5 w-[85%] rounded-md bg-white/[0.06]" />
              </div>
            ) : index % 3 === 0 ? (
              <Pulse className="h-5 w-full rounded-md bg-white/[0.08]" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full calendar card: toolbar + month grid (route / calendar-mode loading). */
export function CalendarCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]"
      aria-hidden
    >
      <div className="flex flex-col gap-3 px-3 pt-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:pt-4">
        <div className="flex items-center gap-2.5">
          <Pulse className="h-9 w-16 rounded-[10px]" />
          <Pulse className="h-9 w-9 rounded-[10px]" />
          <Pulse className="h-9 w-9 rounded-[10px]" />
          <Pulse className="h-6 w-36 sm:w-44" />
        </div>
        <Pulse className="h-9 w-full rounded-[10px] sm:w-44" />
      </div>
      <div className="mt-3 pb-3.5 sm:mt-4 sm:pb-4">
        <CalendarMonthSkeleton />
      </div>
    </div>
  );
}
