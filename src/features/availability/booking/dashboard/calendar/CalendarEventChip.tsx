'use client';

import { useOwnerTestGuidePhase } from '@/features/onboarding-v3/ownerTestGuide';
import { calendarAssigneeLabel } from '../utils/bookingAssigneeBoardLabel';
import { formatMinutesLabel } from './dateUtils';
import { eventChipClass } from './eventStyles';
import type { CalendarEvent } from './types';

interface CalendarEventChipProps {
  event: CalendarEvent;
  onSelect?: () => void;
  showTime?: boolean;
  compact?: boolean;
}

export function CalendarEventChip({
  event,
  onSelect,
  showTime = true,
  compact = false,
}: CalendarEventChipProps) {
  const guidePhase = useOwnerTestGuidePhase();
  const guideThisJob =
    guidePhase !== 'complete' &&
    event.booking?.isTest === true &&
    event.booking.status === 'confirmed';
  const assignee = calendarAssigneeLabel(event.assigneeLabel);
  const timeLabel = formatMinutesLabel(event.startMin);
  const name = assignee ? `${event.title} · ${assignee}` : event.title;
  const className = `flex w-full min-w-0 items-center overflow-hidden rounded-[4px] text-left font-medium leading-tight ${
    compact
      ? 'px-1.5 py-0.5 text-[10px] sm:px-2 sm:py-1 sm:text-[11px]'
      : 'px-2 py-1 text-[11px]'
  } ${eventChipClass(event.status, event.kind)}`;
  const body = compact ? (
    <span className="min-w-0 truncate">
      {showTime ? <span className="opacity-80">{timeLabel} </span> : null}
      {name}
    </span>
  ) : (
    <>
      <span className="min-w-0 truncate">{name}</span>
      {showTime ? (
        <span className="ml-auto hidden shrink-0 text-[10px] opacity-80 sm:inline">
          {timeLabel}
        </span>
      ) : null}
    </>
  );

  if (!onSelect) {
    return <span className={className}>{body}</span>;
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`${className} cursor-pointer`}
      data-owner-test-guide={guideThisJob ? 'job' : undefined}
      data-owner-test-copy={
        guideThisJob
          ? 'Tap your appointment, then mark it complete.'
          : undefined
      }
    >
      {body}
    </button>
  );
}
