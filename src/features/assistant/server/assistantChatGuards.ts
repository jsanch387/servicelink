import { ASSISTANT_BETA_CHAT_TURN_LIMIT } from '@/features/assistant/constants/assistantBetaLimits';
import {
  getAssistantChatUsage,
  type AssistantChatUsage,
} from '@/features/assistant/server/assistantUsageMonth';
import { assertAssistantChatRateLimits } from '@/server/rateLimit/assistantChatRateLimit';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { NextResponse } from 'next/server';

export const ASSISTANT_CHAT_DISABLED_CODE = 'chat_disabled';
export const ASSISTANT_CHAT_LIMIT_CODE = 'chat_limit_reached';
export const ASSISTANT_CHAT_RATE_LIMIT_CODE = 'rate_limited';

export const ASSISTANT_CHAT_DISABLED_ERROR =
  'Ask is temporarily unavailable. Try again later.';

export const ASSISTANT_CHAT_LIMIT_ERROR =
  'You’ve used all Ask questions for this month. It resets next month.';

/** Global kill switch — set ASSISTANT_CHAT_DISABLED=1 (or true/yes/on). */
export function isAssistantChatDisabled(): boolean {
  const raw = process.env.ASSISTANT_CHAT_DISABLED?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

export function assistantChatDisabledResponse(): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: ASSISTANT_CHAT_DISABLED_ERROR,
      code: ASSISTANT_CHAT_DISABLED_CODE,
    },
    { status: 503 }
  );
}

export function assistantChatLimitResponse(
  usage: AssistantChatUsage
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: ASSISTANT_CHAT_LIMIT_ERROR,
      code: ASSISTANT_CHAT_LIMIT_CODE,
      usage: {
        yearMonth: usage.yearMonth,
        used: usage.used,
        limit: usage.limit ?? ASSISTANT_BETA_CHAT_TURN_LIMIT,
        remaining: usage.remaining,
      },
    },
    { status: 429 }
  );
}

export function assistantChatRateLimitResponse(
  retryAfterSec: number
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: 'Too many questions right now. Wait a moment and try again.',
      code: ASSISTANT_CHAT_RATE_LIMIT_CODE,
      retryAfterSec,
    },
    {
      status: 429,
      headers: { 'Retry-After': String(Math.max(1, retryAfterSec)) },
    }
  );
}

/**
 * Kill switch → short burst rate limit → monthly remaining check.
 * Does **not** increment usage — charge only after a successful stream.
 */
export async function assertAssistantChatAllowed(input: {
  businessId: string;
  request: Request;
}): Promise<
  | { ok: true; usage: AssistantChatUsage }
  | { ok: false; response: NextResponse }
> {
  if (isAssistantChatDisabled()) {
    return { ok: false, response: assistantChatDisabledResponse() };
  }

  const rate = await assertAssistantChatRateLimits(
    input.request,
    input.businessId
  );
  if (!rate.ok) {
    return {
      ok: false,
      response: assistantChatRateLimitResponse(rate.retryAfterSec),
    };
  }

  const usage = await getAssistantChatUsage(
    createSupabaseAdminClient(),
    input.businessId
  );
  if (usage.remaining <= 0) {
    return {
      ok: false,
      response: assistantChatLimitResponse(usage),
    };
  }

  return { ok: true, usage };
}

/** Read-only helper for tests / future UI meter. */
export async function peekAssistantChatUsage(
  businessId: string
): Promise<AssistantChatUsage> {
  return getAssistantChatUsage(createSupabaseAdminClient(), businessId);
}
