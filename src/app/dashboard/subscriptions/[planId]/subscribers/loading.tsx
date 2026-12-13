export default function SubscriptionPlanSubscribersLoading() {
  return (
    <main className="min-h-screen w-full flex-1 bg-[var(--dashboard-bg)] px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-6 h-4 w-32 animate-pulse rounded bg-white/[0.06]" />
        <div className="h-8 w-48 animate-pulse rounded bg-white/[0.06]" />
        <div className="mt-3 h-4 w-40 animate-pulse rounded bg-white/[0.04]" />
        <div className="mt-8 space-y-px overflow-hidden rounded-[10px] border border-white/[0.08]">
          {[0, 1, 2, 3].map(row => (
            <div key={row} className="flex items-center gap-4 px-4 py-3">
              <div className="h-3.5 w-28 animate-pulse rounded bg-white/[0.06]" />
              <div className="hidden h-3 w-24 animate-pulse rounded bg-white/[0.04] sm:block" />
              <div className="ml-auto h-3 w-14 animate-pulse rounded bg-white/[0.04]" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
