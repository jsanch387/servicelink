import { ROUTES } from '@/constants/routes';
import { AssistantPage } from '@/features/assistant';
import { isOwnerEmailAllowedForAssistantRollout } from '@/features/assistant/config/assistantRolloutAllowlist';
import {
  ASSISTANT_BETA_CHAT_TURN_LIMIT,
  ASSISTANT_BETA_TEXT_LIMIT,
} from '@/features/assistant/constants/assistantBetaLimits';
import {
  assistantYearMonthUtc,
  getAssistantChatUsage,
  getAssistantTextUsage,
  type AssistantChatUsage,
  type AssistantTextUsage,
} from '@/features/assistant/server/assistantUsageMonth';
import { businessCanUseAssistant } from '@/features/assistant/server/requireAssistantPro';
import { emptyAssistantToday } from '@/features/assistant/today/buildAssistantToday';
import { loadAssistantToday } from '@/features/assistant/today/loadAssistantToday';
import { requireDashboardPageAccess } from '@/features/team/server/requireDashboardPageAccess';
import { createSupabaseAdminClient } from '@/libs/supabase/admin';
import { createSupabaseServerClient } from '@/libs/supabase/server';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

function emptyUsage(): AssistantTextUsage {
  return {
    yearMonth: assistantYearMonthUtc(),
    sent: 0,
    limit: ASSISTANT_BETA_TEXT_LIMIT,
    remaining: ASSISTANT_BETA_TEXT_LIMIT,
  };
}

function emptyChatUsage(): AssistantChatUsage {
  return {
    yearMonth: assistantYearMonthUtc(),
    used: 0,
    limit: ASSISTANT_BETA_CHAT_TURN_LIMIT,
    remaining: ASSISTANT_BETA_CHAT_TURN_LIMIT,
  };
}

export default async function DashboardAssistantPage() {
  const sessionClient = await createSupabaseServerClient();
  const {
    data: { user: sessionUser },
  } = await sessionClient.auth.getUser();
  if (!isOwnerEmailAllowedForAssistantRollout(sessionUser?.email)) {
    redirect(ROUTES.DASHBOARD.MAIN);
  }

  const { supabase, user, context } =
    await requireDashboardPageAccess('customers.read');

  let today = emptyAssistantToday();
  let usage = emptyUsage();
  let chatUsage = emptyChatUsage();
  let isPro = false;
  let showWelcome = true;

  try {
    const admin = createSupabaseAdminClient();
    const [loadedToday, loadedUsage, loadedChatUsage, canUse, profileResult] =
      await Promise.all([
        loadAssistantToday(supabase, context.businessId),
        getAssistantTextUsage(admin, context.businessId),
        getAssistantChatUsage(admin, context.businessId),
        businessCanUseAssistant(context.businessId),
        supabase
          .from('profiles')
          .select('assistant_welcome_seen')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);
    today = loadedToday;
    usage = loadedUsage;
    chatUsage = loadedChatUsage;
    isPro = canUse;
    const profile = profileResult.data as {
      assistant_welcome_seen?: boolean | null;
    } | null;
    showWelcome = profile?.assistant_welcome_seen !== true;
  } catch (error) {
    console.error('[assistant] today load failed', error);
  }

  return (
    <AssistantPage
      today={today}
      usage={usage}
      chatUsage={chatUsage}
      isPro={isPro}
      showWelcome={showWelcome}
    />
  );
}
