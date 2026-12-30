import { stripTrailingSlashes } from "@in-and-out/domain";
import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import type { AiBookingProposal } from "./AiBookingCard";
import type { AiGiftProposal } from "./AiGiftCard";
import type { AiChatCard, AiChatMessage } from "./aiChatTypes";

interface AiChatMetadataPayload {
  cards?: AiChatCard[];
  bookingProposal?: AiBookingProposal;
  giftProposal?: AiGiftProposal;
  suggestedPrompts?: string[];
  showBookingCta?: boolean;
  showAccountCta?: boolean;
}

interface AiChatStreamPayload extends AiChatMetadataPayload {
  text?: string;
  error?: string;
  code?: string;
  disabledUntil?: string;
}

interface AiChatJsonPayload extends AiChatMetadataPayload {
  reply?: string;
  error?: string;
  code?: string;
  disabledUntil?: string;
}

export class AiQuotaExceededClientError extends Error {
  readonly code = "QUOTA_EXCEEDED";
  readonly disabledUntil?: string;

  constructor(message: string, disabledUntil?: string) {
    super(message);
    this.name = "AiQuotaExceededClientError";
    this.disabledUntil = disabledUntil;
  }
}

export class AiModeDisabledClientError extends Error {
  readonly code = "AI_DISABLED";

  constructor(message: string) {
    super(message);
    this.name = "AiModeDisabledClientError";
  }
}

export interface AiChatCompletion {
  cards: AiChatCard[];
  bookingProposal?: AiBookingProposal;
  giftProposal?: AiGiftProposal;
  suggestedPrompts: string[];
  showBookingCta: boolean;
  showAccountCta: boolean;
}

export interface RequestAiChatReplyParams {
  apiBaseUrl: string;
  locale: Locale;
  currentPath: string;
  history: readonly AiChatMessage[];
  onDelta: (deltaText: string) => void;
  onComplete: (completion: AiChatCompletion, replyText?: string) => void;
}

function buildChatEndpoint(apiBaseUrl: string): string {
  const apiBase = stripTrailingSlashes(apiBaseUrl.trim());
  return apiBase ? `${apiBase}/api/ai/chat` : "/api/ai/chat";
}

function getGenericErrorText(isEn: boolean): string {
  return isEn
    ? "Something went wrong. Please try again."
    : "Algo ha salido mal. Inténtalo de nuevo.";
}

function toChatCompletion(payload: AiChatMetadataPayload): AiChatCompletion {
  return {
    cards: Array.isArray(payload.cards) ? payload.cards : [],
    bookingProposal: payload.bookingProposal,
    giftProposal: payload.giftProposal,
    suggestedPrompts: Array.isArray(payload.suggestedPrompts) ? payload.suggestedPrompts : [],
    showBookingCta: Boolean(payload.showBookingCta),
    showAccountCta: Boolean(payload.showAccountCta),
  };
}

function parseSseBlock(rawBlock: string): { eventName: string; rawPayload: string } {
  let eventName = "message";
  let rawPayload = "";

  for (const line of rawBlock.split("\n")) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      rawPayload += line.slice(5).trim();
    }
  }

  return { eventName, rawPayload };
}

function applySseBlock(params: {
  rawBlock: string;
  isEn: boolean;
  onDelta: (deltaText: string) => void;
  onComplete: (completion: AiChatCompletion) => void;
}): void {
  const { eventName, rawPayload } = parseSseBlock(params.rawBlock);
  if (!rawPayload) return;

  const eventPayload = JSON.parse(rawPayload) as AiChatStreamPayload;
  if (eventName === "delta" && eventPayload.text) {
    params.onDelta(eventPayload.text);
    return;
  }
  if (eventName === "done") {
    params.onComplete(toChatCompletion(eventPayload));
    return;
  }
  if (eventName === "error") {
    const message =
      eventPayload.error ||
      (params.isEn
        ? "The AI assistant is temporarily unavailable."
        : "El asistente IA no está disponible en este momento.");
    if (eventPayload.code === "QUOTA_EXCEEDED") {
      throw new AiQuotaExceededClientError(message, eventPayload.disabledUntil);
    }
    if (eventPayload.code === "AI_DISABLED") {
      throw new AiModeDisabledClientError(message);
    }
    throw new Error(message);
  }
}

function drainSseBuffer(params: {
  buffer: string;
  isEn: boolean;
  onDelta: (deltaText: string) => void;
  onComplete: (completion: AiChatCompletion) => void;
}): string {
  let remaining = params.buffer;
  let separatorIndex = remaining.indexOf("\n\n");

  while (separatorIndex !== -1) {
    const rawBlock = remaining.slice(0, separatorIndex);
    remaining = remaining.slice(separatorIndex + 2);
    applySseBlock({
      rawBlock,
      isEn: params.isEn,
      onDelta: params.onDelta,
      onComplete: params.onComplete,
    });
    separatorIndex = remaining.indexOf("\n\n");
  }

  return remaining;
}

async function consumeEventStream(params: {
  body: ReadableStream<Uint8Array>;
  isEn: boolean;
  onDelta: (deltaText: string) => void;
  onComplete: (completion: AiChatCompletion) => void;
}): Promise<void> {
  const reader = params.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = drainSseBuffer({
        buffer,
        isEn: params.isEn,
        onDelta: params.onDelta,
        onComplete: params.onComplete,
      });
    }
  } finally {
    reader.releaseLock();
  }
}

async function consumeJsonReply(params: {
  response: Response;
  isEn: boolean;
  onComplete: (completion: AiChatCompletion, replyText: string) => void;
}): Promise<void> {
  const payload = (await params.response.json().catch(() => ({}))) as AiChatJsonPayload;
  if (!payload.reply) {
    throw new Error(payload.error || getGenericErrorText(params.isEn));
  }
  params.onComplete(toChatCompletion(payload), payload.reply);
}

export async function requestAiChatReply(
  params: RequestAiChatReplyParams,
): Promise<{ usedEventStream: boolean }> {
  const isEn = params.locale === "en";
  const response = await fetch(buildChatEndpoint(params.apiBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      locale: params.locale,
      currentPath: params.currentPath,
      stream: true,
      messages: params.history
        .filter((msg) => !msg.error)
        .slice(-12)
        .map((msg) => ({ role: msg.role, content: msg.content })),
    }),
  });

  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      disabledUntil?: string;
    };
    const message = errorPayload.error || getGenericErrorText(isEn);
    if (errorPayload.code === "QUOTA_EXCEEDED") {
      throw new AiQuotaExceededClientError(message, errorPayload.disabledUntil);
    }
    if (errorPayload.code === "AI_DISABLED") {
      throw new AiModeDisabledClientError(message);
    }
    throw new Error(message);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream") && response.body) {
    await consumeEventStream({
      body: response.body,
      isEn,
      onDelta: params.onDelta,
      onComplete: (completion) => params.onComplete(completion),
    });
    return { usedEventStream: true };
  }

  await consumeJsonReply({
    response,
    isEn,
    onComplete: (completion, replyText) => params.onComplete(completion, replyText),
  });
  return { usedEventStream: false };
}

export function resolveAiChatErrorMessage(error: unknown, isEn: boolean): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return isEn
    ? "Could not reach the AI assistant right now."
    : "No se ha podido conectar con el asistente IA en este momento.";
}
