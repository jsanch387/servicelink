import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_ROLLOUT_OPEN_TO_ALL,
  isOwnerEmailAllowedForAssistantRollout,
} from '../config/assistantRolloutAllowlist';

describe('assistantRolloutAllowlist', () => {
  it('stays closed except for the allowlisted owner', () => {
    expect(ASSISTANT_ROLLOUT_OPEN_TO_ALL).toBe(false);
    expect(
      isOwnerEmailAllowedForAssistantRollout('jesuss387@gmail.com')
    ).toBe(true);
    expect(
      isOwnerEmailAllowedForAssistantRollout('  JesusS387@gmail.com  ')
    ).toBe(true);
    expect(isOwnerEmailAllowedForAssistantRollout('other@shop.com')).toBe(
      false
    );
    expect(isOwnerEmailAllowedForAssistantRollout(null)).toBe(false);
  });
});
