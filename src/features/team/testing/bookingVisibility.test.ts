import { describe, expect, it } from 'vitest';

import { permissionsForRole } from '../constants/teamPermissions';
import {
  actorCanAccessBooking,
  assignedUserFilter,
} from '../utils/bookingVisibility';

const member = {
  userId: 'member-1',
  isOwner: false,
  permissions: permissionsForRole('member'),
};

const coordinator = {
  userId: 'coord-1',
  isOwner: false,
  permissions: permissionsForRole('coordinator'),
};

describe('bookingVisibility', () => {
  it('limits a member to appointments assigned to them', () => {
    expect(assignedUserFilter(member, false)).toBe('member-1');
    expect(assignedUserFilter(member, true)).toBe('member-1');
    expect(actorCanAccessBooking(member, 'member-1')).toBe(true);
    expect(actorCanAccessBooking(member, 'someone-else')).toBe(false);
    expect(actorCanAccessBooking(member, null)).toBe(false);
  });

  it('lets a coordinator see the shop and still filter to themselves', () => {
    expect(assignedUserFilter(coordinator, false)).toBeNull();
    expect(assignedUserFilter(coordinator, true)).toBe('coord-1');
    expect(actorCanAccessBooking(coordinator, 'member-1')).toBe(true);
    expect(actorCanAccessBooking(coordinator, null)).toBe(true);
  });
});
