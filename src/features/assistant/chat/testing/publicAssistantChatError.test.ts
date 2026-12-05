import {
  publicAssistantChatError,
  shouldChargeChatTurnOnStreamEnd,
} from '@/features/assistant/chat/server/publicAssistantChatError';
import { describe, expect, it } from 'vitest';

describe('publicAssistantChatError', () => {
  it('hides invalid API key details', () => {
    expect(
      publicAssistantChatError(
        new Error('Incorrect API key provided: key_JwMo********FskN')
      )
    ).toBe('Ask is temporarily unavailable. Try again later.');
  });

  it('returns a generic retry message for unknown errors', () => {
    expect(publicAssistantChatError(new Error('boom'))).toBe(
      'Couldn’t get a reply. Try again.'
    );
  });
});

describe('shouldChargeChatTurnOnStreamEnd', () => {
  it('charges only a clean completed stream', () => {
    expect(
      shouldChargeChatTurnOnStreamEnd({
        outcomeStatus: 'completed',
        isAborted: false,
      })
    ).toBe(true);
  });

  it('does not charge failed, aborted, or cancelled streams', () => {
    expect(
      shouldChargeChatTurnOnStreamEnd({
        outcomeStatus: 'failed',
        isAborted: false,
      })
    ).toBe(false);
    expect(
      shouldChargeChatTurnOnStreamEnd({
        outcomeStatus: 'aborted',
        isAborted: false,
      })
    ).toBe(false);
    expect(
      shouldChargeChatTurnOnStreamEnd({
        outcomeStatus: 'completed',
        isAborted: true,
      })
    ).toBe(false);
    expect(
      shouldChargeChatTurnOnStreamEnd({
        outcomeStatus: 'completed',
        isAborted: false,
        isCancelled: true,
      })
    ).toBe(false);
  });
});
