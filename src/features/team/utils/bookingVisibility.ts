import {
  can,
  type DashboardPermissionContext,
} from '../constants/teamPermissions';

export type BookingActor = DashboardPermissionContext & { userId: string };

/** Coordinator, manager, and owner. Members only see assigned appointments. */
export function seesEveryShopBooking(
  actor: DashboardPermissionContext
): boolean {
  return can(actor, 'bookings.readAll');
}

/**
 * User id to filter bookings by.
 * Null means the actor may see the whole shop.
 */
export function assignedUserFilter(
  actor: BookingActor,
  requestedAssignedToMe: boolean
): string | null {
  if (!seesEveryShopBooking(actor)) return actor.userId;
  return requestedAssignedToMe ? actor.userId : null;
}

/** Run, complete, and open a job. Members only pass when it is assigned to them. */
export function actorCanAccessBooking(
  actor: BookingActor,
  assignedUserId: string | null | undefined
): boolean {
  if (seesEveryShopBooking(actor)) return true;
  const assigned = assignedUserId?.trim() ?? '';
  return assigned.length > 0 && assigned === actor.userId;
}
