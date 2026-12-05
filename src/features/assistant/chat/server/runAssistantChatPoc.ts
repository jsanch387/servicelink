import { ASSISTANT_CHAT_POC_SYSTEM_PROMPT } from '@/features/assistant/chat/constants/assistantChatPrompt';
import {
  publicAssistantChatError,
  shouldChargeChatTurnOnStreamEnd,
} from '@/features/assistant/chat/server/publicAssistantChatError';
import { buildAssistantChatTools } from '@/features/assistant/chat/tools/buildAssistantChatTools';
import { openai } from '@ai-sdk/openai';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  type UIMessage,
} from 'ai';

const POC_MODEL = process.env.ASSISTANT_CHAT_MODEL?.trim() || 'gpt-4o-mini';

export async function runAssistantChatPoc(args: {
  messages: UIMessage[];
  businessId: string;
  /** Increment the monthly Ask meter after a successful completed stream. */
  onSuccessfulTurn?: () => Promise<void>;
}): Promise<Response> {
  if (!process.env.OPENAI_API_KEY?.trim()) {
    return Response.json(
      {
        success: false,
        error: 'Assistant chat is not configured yet.',
        code: 'chat_not_configured',
      },
      { status: 503 }
    );
  }

  const modelMessages = await convertToModelMessages(args.messages);
  const tools = buildAssistantChatTools({ businessId: args.businessId });

  let charged = false;
  const chargeSuccessfulTurn = async () => {
    if (charged || !args.onSuccessfulTurn) return;
    charged = true;
    try {
      await args.onSuccessfulTurn();
    } catch (chargeError) {
      console.error('[assistant:chat] turn charge failed', chargeError);
    }
  };

  const result = streamText({
    model: openai(POC_MODEL),
    system: ASSISTANT_CHAT_POC_SYSTEM_PROMPT,
    messages: modelMessages,
    tools,
    stopWhen: isStepCount(8),
    onError: ({ error }) => {
      console.error('[assistant:chat] streamText error', error);
    },
  });

  return createUIMessageStreamResponse({
    stream: result.toUIMessageStream({
      onError: error => {
        console.error('[assistant:chat] ui stream error', error);
        return publicAssistantChatError(error);
      },
      onEnd: event => {
        if (
          shouldChargeChatTurnOnStreamEnd({
            outcomeStatus: event.outcome.status,
            isAborted: event.isAborted,
            isCancelled: event.isCancelled,
          })
        ) {
          void chargeSuccessfulTurn();
        }
      },
    }),
  });
}
