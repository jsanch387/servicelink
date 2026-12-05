import type { AssistantDraft, ActivityEntry } from '../types';

const ACTIVITY_PREPEND_LIMIT = 50;

/**
 * Optimistic activity rows after a successful send — so Morning Activity
 * updates when the owner goes back without waiting for a full reload.
 */
export function activityFromSuccessfulDrafts(
  drafts: readonly AssistantDraft[],
  successIds: readonly string[],
  stamp = Date.now()
): ActivityEntry[] {
  const idSet = new Set(successIds);
  return drafts
    .filter(draft => idSet.has(draft.id))
    .map((draft, index) => {
      const review = draft.subject === 'review_followup';
      const quote = draft.subject === 'quote_followup';
      const invoice = draft.subject === 'invoice_reminder';
      const topic = review
        ? 'review'
        : quote || invoice
          ? 'reminder'
          : 'rebook';
      const what = review
        ? 'review follow-up'
        : quote
          ? 'quote follow-up'
          : invoice
            ? 'invoice reminder'
            : 'check-in';
      const name = draft.customerName.trim() || 'A customer';

      return {
        id: `local-sent-${draft.id}-${stamp}-${index}`,
        time: 'Today',
        label: review
          ? 'Review follow-up sent'
          : quote
            ? 'Quote follow-up sent'
            : invoice
              ? 'Invoice reminder sent'
              : 'Check-in sent',
        detail: `You sent ${name}’s ${what}.`,
        customerName: name,
        kind: topic,
        topic,
        actor: 'You' as const,
      };
    });
}

export function prependActivityEntries(
  current: readonly ActivityEntry[],
  next: readonly ActivityEntry[]
): ActivityEntry[] {
  if (next.length === 0) return [...current];
  return [...next, ...current].slice(0, ACTIVITY_PREPEND_LIMIT);
}
