/**
 * Temporary Assistant nav / route rollout (signed-in account emails).
 *
 * - OPEN_TO_ALL true: every eligible account sees Assistant.
 * - Non-empty + OPEN_TO_ALL false: only listed accounts see nav + page.
 * - Empty list + OPEN_TO_ALL false: Assistant is hidden for everyone.
 */
export const ASSISTANT_ROLLOUT_OWNER_EMAILS: readonly string[] = [
  'jesuss387@gmail.com',
];

/** Open Assistant to every account (ignores the email list). */
export const ASSISTANT_ROLLOUT_OPEN_TO_ALL = false;

export function isOwnerEmailAllowedForAssistantRollout(
  email: string | null | undefined
): boolean {
  if (ASSISTANT_ROLLOUT_OPEN_TO_ALL) return true;
  if (ASSISTANT_ROLLOUT_OWNER_EMAILS.length === 0) return false;

  const normalized = email?.trim().toLowerCase() ?? '';
  if (!normalized) return false;
  return ASSISTANT_ROLLOUT_OWNER_EMAILS.some(
    entry => entry.toLowerCase() === normalized
  );
}
