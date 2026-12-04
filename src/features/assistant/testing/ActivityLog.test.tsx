import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ActivityLog } from '../components/ActivityLog';
import type { ActivityEntry } from '../types';

afterEach(() => {
  cleanup();
});

function entry(index: number): ActivityEntry {
  return {
    id: `entry-${index}`,
    time: `${index}:00 AM`,
    label: index % 2 === 0 ? 'Review follow-up sent' : 'Check-in sent',
    detail: `Detail ${index}`,
    customerName: `Customer ${index}`,
    kind: index % 2 === 0 ? 'review' : 'rebook',
    topic: index % 2 === 0 ? 'review' : 'rebook',
    actor: 'You',
  };
}

describe('ActivityLog', () => {
  it('shows the first 10 rows and paginates the rest', async () => {
    const user = userEvent.setup();
    const entries = Array.from({ length: 11 }, (_, index) => entry(index));

    render(
      <ActivityLog
        entries={entries}
        filter="all"
        onFilterChange={vi.fn()}
        onBack={vi.fn()}
      />
    );

    expect(screen.getByText('Customer 0')).toBeTruthy();
    expect(screen.getByText('Customer 9')).toBeTruthy();
    expect(screen.queryByText('Customer 10')).toBeNull();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.queryByText('Customer 0')).toBeNull();
    expect(screen.getByText('Customer 10')).toBeTruthy();
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();
  });

  it('hides pagination when there are 10 or fewer rows', () => {
    const entries = Array.from({ length: 2 }, (_, index) => entry(index));

    render(
      <ActivityLog
        entries={entries}
        filter="all"
        onFilterChange={vi.fn()}
        onBack={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });
});
