import type { BookingPaymentSummaryDisplay } from '../types';
import { bookingDepositDueCents } from '../utils/bookingDepositDisplay';
import type { CalendarEvent, CalendarEventKind } from './types';

/** Gray diagonal hatch for time-off chips and month day cells. */
export const TIME_OFF_HATCH_CLASS =
  'bg-[linear-gradient(rgba(255,255,255,0.04),rgba(255,255,255,0.04)),repeating-linear-gradient(-45deg,rgba(255,255,255,0.12)_0_1.5px,transparent_1.5px_7px)]';

/**
 * Soft tint + colored left edge of the chip (follows the rounded outline).
 */
export function eventChipClass(
  status: CalendarEvent['status'],
  kind: CalendarEventKind = 'booking',
  payment?: BookingPaymentSummaryDisplay | null
): string {
  if (kind === 'timeOff') {
    return `border border-white/10 text-zinc-300 ${TIME_OFF_HATCH_CLASS}`;
  }
  if (status === 'completed') {
    return 'border-l-[3px] border-l-emerald-400 bg-emerald-500/[0.12] text-white';
  }
  if (status === 'cancelled') {
    return 'border-l-[3px] border-l-rose-400 bg-rose-500/[0.12] text-white';
  }
  if (status === 'expired') {
    return 'border-l-[3px] border-l-zinc-500 bg-white/[0.08] text-zinc-300';
  }
  if (status === 'requested') {
    return 'border-l-[3px] border-l-amber-400 bg-amber-500/[0.12] text-white';
  }
  if (bookingDepositDueCents(payment) > 0) {
    return 'border-l-[3px] border-l-amber-400 bg-amber-500/[0.12] text-white';
  }
  return 'border-l-[3px] border-l-sky-400 bg-sky-500/[0.12] text-white';
}
