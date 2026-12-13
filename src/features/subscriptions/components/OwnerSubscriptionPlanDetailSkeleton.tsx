'use client';

import React from 'react';

function Pulse({ className }: { className: string }) {
  return <div className={`bg-white/[0.08] ${className}`} aria-hidden />;
}

/** Route-level skeleton for plan detail. */
export const OwnerSubscriptionPlanDetailSkeleton: React.FC = () => {
  return (
    <main className="min-h-screen w-full flex-1 overflow-x-hidden overflow-y-auto bg-[var(--dashboard-bg)] px-4 pt-6 pb-28 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
      <div
        className="mx-auto w-full max-w-6xl animate-pulse"
        aria-busy="true"
        aria-label="Loading plan"
      >
        <Pulse className="mb-6 h-5 w-36 rounded" />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <Pulse className="h-8 w-56 max-w-[80%] rounded-lg sm:h-9" />
            <Pulse className="mt-2 h-4 w-40 rounded" />
          </div>
          <div className="flex gap-2">
            <Pulse className="h-9 w-28 rounded-lg" />
            <Pulse className="h-9 w-9 rounded-lg" />
          </div>
        </div>

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Pulse className="h-4 w-14 rounded" />
              <Pulse className="h-7 w-24 rounded-lg" />
            </div>
            <div className="space-y-0 divide-y divide-white/[0.06] border-b border-white/[0.08]">
              <div className="flex gap-6 pb-2">
                <Pulse className="h-3 w-12 rounded" />
                <Pulse className="h-3 w-14 rounded" />
                <Pulse className="h-3 w-20 rounded" />
              </div>
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="flex gap-6 py-3.5">
                  <div className="w-24">
                    <Pulse className="h-4 w-12 rounded" />
                    <Pulse className="mt-1.5 h-3 w-16 rounded" />
                  </div>
                  <div className="w-28">
                    <Pulse className="h-4 w-20 rounded" />
                    <Pulse className="mt-1.5 h-3 w-10 rounded" />
                  </div>
                  <Pulse className="h-4 w-16 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-8">
            <div>
              <Pulse className="mb-3 h-4 w-24 rounded" />
              <div className="flex items-center justify-between rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
                <Pulse className="h-4 w-16 rounded" />
                <Pulse className="h-4 w-8 rounded" />
              </div>
            </div>
            <div>
              <Pulse className="mb-3 h-4 w-24 rounded" />
              <div className="space-y-2 rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-4">
                <Pulse className="h-3.5 w-full rounded" />
                <Pulse className="h-3.5 w-[80%] rounded" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
