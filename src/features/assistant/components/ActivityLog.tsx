'use client';

import {
  FilterMenu,
  GlassCard,
  ListPagination,
  listPageCount,
  listPageItems,
} from '@/components/shared';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import React, { useEffect, useState } from 'react';

import type { ActivityEntry, ActivityFilter } from '../types';

const ACTIVITY_PAGE_SIZE = 10;

const FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'review', label: 'Reviews' },
  { id: 'rebook', label: 'Rebooks' },
];

export function ActivityLog({
  entries,
  filter,
  onFilterChange,
  onBack,
}: {
  entries: readonly ActivityEntry[];
  filter: ActivityFilter;
  onFilterChange: (filter: ActivityFilter) => void;
  onBack: () => void;
}) {
  const [page, setPage] = useState(0);
  const pageCount = listPageCount(entries.length, ACTIVITY_PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(0, pageCount - 1));
  const rows = listPageItems(entries, currentPage, ACTIVITY_PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [filter]);

  useEffect(() => {
    setPage(current => Math.min(current, Math.max(0, pageCount - 1)));
  }, [pageCount]);

  return (
    <section className="space-y-5">
      <header className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-0.5 text-sm font-medium text-white/60 transition-colors hover:text-white"
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden />
          Assistant
        </button>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2">
          <h2 className="col-start-1 row-start-1 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Activity
          </h2>
          <p className="col-start-1 row-start-2 text-sm text-white/60 sm:text-base">
            Recent follow-ups you’ve sent from Assistant.
          </p>
          <div className="col-start-2 row-start-2 self-end">
            <FilterMenu
              options={FILTERS}
              value={filter}
              onChange={onFilterChange}
              menuLabel="Activity"
              iconOnlyOnMobile
            />
          </div>
        </div>
      </header>

      {entries.length === 0 ? (
        <p className="py-6 text-sm text-white/55">Nothing in this view yet.</p>
      ) : (
        <>
          <GlassCard
            padding="none"
            rounded="rounded-2xl"
            className="!h-auto w-full"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem]">
                <thead>
                  <tr className="border-b border-white/[0.08]">
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/50 sm:px-5">
                      Action
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/50 sm:px-5">
                      Customer
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/50 sm:px-5">
                      When
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(entry => (
                    <tr
                      key={entry.id}
                      className="border-b border-white/[0.06] last:border-0"
                    >
                      <td className="max-w-[18rem] px-4 py-3.5 align-middle sm:px-5">
                        <span className="block truncate text-sm font-medium text-white">
                          {entry.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-sm text-white/60 sm:px-5">
                        {entry.customerName?.trim() || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-middle text-sm tabular-nums text-white/60 sm:px-5">
                        {entry.time}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          <ListPagination
            page={currentPage}
            pageCount={pageCount}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
