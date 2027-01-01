import React from 'react';

/** Matches list StatusPill labels + calendar chip colors (`eventStyles`). */
const ITEMS = [
  { label: 'Confirmed', dot: 'bg-sky-400' },
  { label: 'Completed', dot: 'bg-emerald-400' },
  { label: 'Requested', dot: 'bg-amber-400' },
  { label: 'Deposit due', dot: 'bg-amber-400' },
] as const;

export function CalendarStatusLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {ITEMS.map(item => (
        <li
          key={item.label}
          className="inline-flex items-center gap-2 text-xs text-white/55"
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`}
            aria-hidden
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
