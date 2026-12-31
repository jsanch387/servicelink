'use client';

import { useOwnerTestGuidePhase } from '@/features/onboarding-v3/ownerTestGuide';
import { calendarAssigneeLabel } from '../utils/bookingAssigneeBoardLabel';
import { bookingDepositStatusLabel } from '../utils/bookingDepositDisplay';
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
  const depositLabel = bookingDepositStatusLabel(event.booking?.payment);
  const name = assignee ? `${event.title} · ${assignee}` : event.title;
  const chipTitle = depositLabel ? `${name} · ${depositLabel}` : name;
  const className = `flex w-full min-w-0 items-center overflow-hidden rounded-[4px] text-left font-medium leading-tight ${
    compact
      ? 'px-1.5 py-0.5 text-[10px] sm:px-2 sm:py-1 sm:text-[11px]'
      : 'px-2 py-1 text-[11px]'
  } ${eventChipClass(event.status, event.kind, event.booking?.payment)}`;
  const body = compact ? (
    <span className="min-w-0 truncate">
      {showTime ? <span className="opacity-80">{timeLabel} </span> : null}
      {chipTitle}
    </span>
  ) : (
    <>
      <span className="min-w-0 truncate">{chipTitle}</span>
      {showTime ? (
        <span className="ml-auto hidden shrink-0 text-[10px] opacity-80 sm:inline">
          {timeLabel}
        </span>
      ) : null}
    </>
  );

  if (!onSelect) {
    return (
      <span className={className} title={chipTitle}>
        {body}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      title={chipTitle}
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
