import {
  activityFromSuccessfulDrafts,
  prependActivityEntries,
} from '../utils/activityFromSuccessfulDrafts';
import type { ActivityEntry, AssistantDraft } from '../types';
import { describe, expect, it } from 'vitest';

const draft = (
  partial: Partial<AssistantDraft> & Pick<AssistantDraft, 'id'>
): AssistantDraft => ({
  label: 'Review follow-up',
  customerName: 'Jane',
  customerId: 'jane',
  detail: 'No review yet',
  body: 'Hi',
  status: 'ready',
  subject: 'review_followup',
  ...partial,
});

describe('activityFromSuccessfulDrafts', () => {
  it('builds review and check-in sent rows', () => {
    const rows = activityFromSuccessfulDrafts(
      [
        draft({
          id: 'r1',
          customerName: 'Jane Doe',
          subject: 'review_followup',
        }),
        draft({
          id: 'c1',
          customerName: 'Sarah Lee',
          subject: 'rebook_checkin',
          label: 'Booking message',
        }),
      ],
      ['r1', 'c1'],
      1000
    );

    expect(rows).toEqual([
      expect.objectContaining({
        id: 'local-sent-r1-1000-0',
        time: 'Today',
        label: 'Review follow-up sent',
        customerName: 'Jane Doe',
        kind: 'review',
        actor: 'You',
      }),
      expect.objectContaining({
        id: 'local-sent-c1-1000-1',
        label: 'Check-in sent',
        customerName: 'Sarah Lee',
        kind: 'rebook',
      }),
    ]);
  });
});

describe('prependActivityEntries', () => {
  it('puts new rows first and caps length', () => {
    const existing: ActivityEntry[] = [
      {
        id: 'old',
        time: 'Yesterday',
        label: 'Check-in sent',
        detail: 'old',
        kind: 'rebook',
        topic: 'rebook',
        actor: 'You',
      },
    ];
    const next = activityFromSuccessfulDrafts(
      [draft({ id: 'r1', customerName: 'Jane' })],
      ['r1'],
      1
    );

    expect(prependActivityEntries(existing, next)[0]?.id).toBe(
      'local-sent-r1-1-0'
    );
    expect(prependActivityEntries(existing, next)).toHaveLength(2);
  });
});
