/**
 * Map stream/provider failures to a safe owner-facing string.
 * Never echo API keys or raw provider payloads.
 */
export function publicAssistantChatError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const lower = message.toLowerCase();
  if (
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    lower.includes('401')
  ) {
    return 'Ask is temporarily unavailable. Try again later.';
  }

  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('429')
  ) {
    return 'Ask is busy right now. Wait a moment and try again.';
  }

  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('network') ||
    lower.includes('fetch failed')
  ) {
    return 'Couldn’t reach Ask. Check your connection and try again.';
  }

  return 'Couldn’t get a reply. Try again.';
}

/** Charge only when the stream finished cleanly with a reply. */
export function shouldChargeChatTurnOnStreamEnd(input: {
  outcomeStatus: 'completed' | 'failed' | 'aborted' | 'unknown';
  isAborted: boolean;
  isCancelled?: true;
}): boolean {
  if (input.isAborted || input.isCancelled) return false;
  return input.outcomeStatus === 'completed';
}
