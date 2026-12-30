import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { createSignal, type Accessor, type Setter } from "solid-js";
import {
  AiModeDisabledClientError,
  AiQuotaExceededClientError,
  requestAiChatReply,
  resolveAiChatErrorMessage,
  type AiChatCompletion,
} from "./aiChatClient";
import type { AiChatMessage } from "./aiChatTypes";

export interface CreateAiChatSenderParams {
  apiBaseUrl: Accessor<string>;
  locale: Accessor<Locale>;
  pathname: Accessor<string>;
  messages: Accessor<AiChatMessage[]>;
  setMessages: Setter<AiChatMessage[]>;
  onAfterSend: () => void;
  onQuotaExceeded?: (disabledUntil?: string) => void;
  onAiDisabled?: () => void;
}

function createMessageId(prefix: "u" | "a"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createAssistantUpserter(
  assistantId: string,
  setMessages: Setter<AiChatMessage[]>,
): {
  isInserted: () => boolean;
  upsert: (updater: (prevMsg: AiChatMessage) => AiChatMessage) => void;
} {
  let assistantInserted = false;

  const upsert = (updater: (prevMsg: AiChatMessage) => AiChatMessage) => {
    setMessages((prev) => {
      if (!assistantInserted) {
        assistantInserted = true;
        const base: AiChatMessage = {
          id: assistantId,
          role: "assistant",
          content: "",
          streaming: true,
        };
        return [...prev, updater(base)];
      }
      return prev.map((msg) => (msg.id === assistantId ? updater(msg) : msg));
    });
  };

  return {
    isInserted: () => assistantInserted,
    upsert,
  };
}

function applyCompletionMessage(
  prevMsg: AiChatMessage,
  completion: AiChatCompletion,
  replyText?: string,
): AiChatMessage {
  return {
    ...prevMsg,
    content: replyText ?? prevMsg.content,
    streaming: false,
    cards: completion.cards,
    bookingProposal: completion.bookingProposal,
    giftProposal: completion.giftProposal,
    suggestedPrompts: completion.suggestedPrompts,
    showBookingCta: completion.showBookingCta,
    showAccountCta: completion.showAccountCta,
  };
}

function recordChatFailure(params: {
  error: unknown;
  isEn: boolean;
  isInserted: boolean;
  upsertAssistant: (updater: (prevMsg: AiChatMessage) => AiChatMessage) => void;
  setMessages: Setter<AiChatMessage[]>;
}): void {
  const fallback = resolveAiChatErrorMessage(params.error, params.isEn);
  if (params.isInserted) {
    params.upsertAssistant((msg) => ({
      ...msg,
      content: msg.content || fallback,
      streaming: false,
      error: !msg.content,
    }));
    return;
  }

  params.setMessages((prev) => [
    ...prev,
    {
      id: `e-${Date.now()}`,
      role: "assistant",
      content: fallback,
      error: true,
    },
  ]);
}

async function streamAssistantReply(params: {
  apiBaseUrl: string;
  locale: Locale;
  currentPath: string;
  history: AiChatMessage[];
  setMessages: Setter<AiChatMessage[]>;
  onQuotaExceeded?: (disabledUntil?: string) => void;
  onAiDisabled?: () => void;
}): Promise<void> {
  const isEn = params.locale === "en";
  const assistant = createAssistantUpserter(createMessageId("a"), params.setMessages);

  try {
    const { usedEventStream } = await requestAiChatReply({
      apiBaseUrl: params.apiBaseUrl,
      locale: params.locale,
      currentPath: params.currentPath,
      history: params.history,
      onDelta: (deltaText) => {
        assistant.upsert((msg) => ({
          ...msg,
          content: msg.content + deltaText,
          streaming: true,
        }));
      },
      onComplete: (completion, replyText) => {
        assistant.upsert((msg) => applyCompletionMessage(msg, completion, replyText));
      },
    });

    if (!usedEventStream) return;
    if (!assistant.isInserted()) {
      throw new Error(
        isEn
          ? "The AI assistant returned an empty response."
          : "El asistente IA devolvió una respuesta vacía.",
      );
    }
    assistant.upsert((msg) => ({ ...msg, streaming: false }));
  } catch (error) {
    if (error instanceof AiQuotaExceededClientError && params.onQuotaExceeded) {
      if (assistant.isInserted()) {
        assistant.upsert((msg) => ({ ...msg, streaming: false }));
      }
      params.onQuotaExceeded(error.disabledUntil);
      return;
    }
    if (error instanceof AiModeDisabledClientError) {
      params.onAiDisabled?.();
    }
    recordChatFailure({
      error,
      isEn,
      isInserted: assistant.isInserted(),
      upsertAssistant: assistant.upsert,
      setMessages: params.setMessages,
    });
  }
}

export function createAiChatSender(params: CreateAiChatSenderParams) {
  const [input, setInput] = createSignal("");
  const [sending, setSending] = createSignal(false);

  const runReply = async (nextHistory: AiChatMessage[]) => {
    setSending(true);
    try {
      await streamAssistantReply({
        apiBaseUrl: params.apiBaseUrl(),
        locale: params.locale(),
        currentPath: params.pathname(),
        history: nextHistory,
        setMessages: params.setMessages,
        onQuotaExceeded: params.onQuotaExceeded,
        onAiDisabled: params.onAiDisabled,
      });
    } finally {
      setSending(false);
      params.onAfterSend();
    }
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input()).trim();
    if (!text || sending()) return;

    const nextHistory: AiChatMessage[] = [
      ...params.messages(),
      { id: createMessageId("u"), role: "user", content: text },
    ];
    params.setMessages(nextHistory);
    setInput("");
    await runReply(nextHistory);
  };

  const retryMessage = async (errorMessageId: string) => {
    if (sending()) return;
    const current = params.messages();
    const errorIndex = current.findIndex((msg) => msg.id === errorMessageId && msg.error);
    if (errorIndex === -1) return;

    const nextHistory = current.slice(0, errorIndex);
    if (!nextHistory.some((msg) => msg.role === "user")) return;

    params.setMessages(nextHistory);
    await runReply(nextHistory);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  return {
    input,
    setInput,
    sending,
    sendMessage,
    retryMessage,
    handleKeyDown,
  };
}
