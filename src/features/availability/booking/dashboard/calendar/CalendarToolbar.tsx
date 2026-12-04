'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import type { CalendarRange } from './types';

const RANGES: { id: CalendarRange; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

const navButtonClassName =
  'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/12 bg-white/[0.04] text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white sm:h-9 sm:w-9';

interface CalendarToolbarProps {
  title: string;
  range: CalendarRange;
  isToday: boolean;
  onRangeChange: (range: CalendarRange) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

export function CalendarToolbar({
  title,
  range,
  isToday,
  onRangeChange,
  onPrev,
  onNext,
  onToday,
}: CalendarToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onToday}
          disabled={isToday}
          className={`h-8 shrink-0 rounded-[10px] border px-3 text-xs font-semibold transition-colors sm:h-9 sm:px-3.5 ${
            isToday
              ? 'cursor-not-allowed border-white/8 bg-transparent text-zinc-500'
              : 'cursor-pointer border-white/12 bg-white/[0.04] text-zinc-200 hover:border-white/20 hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          Today
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous"
            title="Previous"
            className={navButtonClassName}
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next"
            title="Next"
            className={navButtonClassName}
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>
        <h2 className="min-w-0 truncate text-base font-semibold tracking-tight text-white sm:text-lg">
          {title}
        </h2>
      </div>

      <div
        role="tablist"
        aria-label="Calendar range"
        className="flex h-9 w-full items-center rounded-[10px] border border-white/12 bg-white/[0.06] p-0.5 sm:w-auto"
      >
        {RANGES.map(option => {
          const selected = range === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onRangeChange(option.id)}
              className={`h-8 min-w-0 flex-1 cursor-pointer rounded-[8px] px-3.5 text-xs font-semibold sm:min-w-[3.75rem] sm:flex-none ${
                selected
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
