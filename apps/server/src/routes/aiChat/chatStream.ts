import type { AppLocale } from "@in-and-out/domain";
import type { AiChatEnvConfig } from "../../config/env.js";
import { buildSystemInstruction } from "./catalogPrompt.js";
import {
  META_DELIMITER,
  getQuotaExceededMessage,
  getUnavailableMessage,
  type AiBookingProposal,
  type AiChatAvailabilityLoader,
  type AiChatCard,
  type AiChatLogger,
  type AiChatMessage,
  type AiGiftProposal,
  type CatalogSnapshot,
  type LlmMetaOutput,
} from "./contracts.js";
import { openLlmTokenStream } from "./llmClient.js";
import { parseLlmMetaOnly } from "./llmResponseParser.js";
import { resolveCards } from "./cardResolver.js";
import { resolveBookingProposal, resolveGiftProposal } from "./proposalResolver.js";
import { LlmQuotaExceededError, type ActiveQuotaCooldown } from "./quotaCooldown.js";

export interface ResolvedChatEnrichment {
  cards: AiChatCard[];
  suggestedPrompts: string[];
  showBookingCta: boolean;
  showAccountCta: boolean;
  bookingProposal?: AiBookingProposal;
  giftProposal?: AiGiftProposal;
}

export interface ResolveEnrichmentParams {
  meta: LlmMetaOutput;
  snapshot: CatalogSnapshot;
  locale: AppLocale;
  authenticated: boolean;
  availabilityLoader?: AiChatAvailabilityLoader;
  logger?: AiChatLogger;
}

export async function resolveChatEnrichment(
  params: ResolveEnrichmentParams,
): Promise<ResolvedChatEnrichment> {
  const { meta, snapshot, locale, authenticated, availabilityLoader, logger } = params;
  const cards = resolveCards(meta.recommendedIds, snapshot, locale, authenticated);
  const giftProposal = resolveGiftProposal(meta.giftProposal, snapshot, locale);

  let bookingProposal: AiBookingProposal | undefined;
  if (meta.bookingLookup && availabilityLoader) {
    try {
      bookingProposal = await resolveBookingProposal(
        meta.bookingLookup,
        snapshot,
        locale,
        availabilityLoader,
      );
    } catch (availErr) {
      logger?.error({ err: availErr }, "AI booking availability lookup failed");
    }
  }

  return {
    cards,
    suggestedPrompts: meta.suggestedPrompts ?? [],
    showBookingCta: Boolean(meta.showBookingCta),
    showAccountCta: Boolean(meta.showAccountCta),
    ...(bookingProposal ? { bookingProposal } : {}),
    ...(giftProposal ? { giftProposal } : {}),
  };
}

function formatSseEvent(event: string, payload: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function enqueueDelta(controller: ReadableStreamDefaultController<Uint8Array>, text: string): void {
  if (text) {
    controller.enqueue(formatSseEvent("delta", { text }));
  }
}

interface MetaSplitState {
  pending: string;
  inMeta: boolean;
  metaBuffer: string;
}

function consumeStreamChunk(
  state: MetaSplitState,
  chunk: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
): void {
  if (state.inMeta) {
    state.metaBuffer += chunk;
    return;
  }

  state.pending += chunk;
  const delimIdx = state.pending.indexOf(META_DELIMITER);
  if (delimIdx !== -1) {
    enqueueDelta(controller, state.pending.slice(0, delimIdx).trimEnd());
    state.inMeta = true;
    state.metaBuffer = state.pending.slice(delimIdx + META_DELIMITER.length);
    state.pending = "";
    return;
  }

  const keepTail = META_DELIMITER.length - 1;
  if (state.pending.length <= keepTail) return;
  const safeToSend = state.pending.slice(0, state.pending.length - keepTail);
  state.pending = state.pending.slice(state.pending.length - keepTail);
  enqueueDelta(controller, safeToSend);
}

async function pumpTokenStream(
  tokenStream: AsyncGenerator<string>,
  controller: ReadableStreamDefaultController<Uint8Array>,
): Promise<string> {
  const state: MetaSplitState = { pending: "", inMeta: false, metaBuffer: "" };
  for await (const chunk of tokenStream) {
    consumeStreamChunk(state, chunk, controller);
  }
  if (!state.inMeta && state.pending) {
    enqueueDelta(controller, state.pending.trimEnd());
  }
  return state.metaBuffer;
}

export interface CreateSseChatResponseParams {
  aiChatConfig: AiChatEnvConfig;
  catalogContext: string;
  locale: AppLocale;
  messages: readonly AiChatMessage[];
  snapshot: CatalogSnapshot;
  authenticated: boolean;
  fetchImpl: typeof fetch;
  availabilityLoader?: AiChatAvailabilityLoader;
  logger?: AiChatLogger;
  onQuotaExceeded?: (error: LlmQuotaExceededError) => Promise<ActiveQuotaCooldown>;
}

export function createSseChatResponse(params: CreateSseChatResponseParams): Response {
  const systemInstruction = buildSystemInstruction(params.catalogContext, params.locale, "stream");
  const sseStream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const tokenStream = openLlmTokenStream(
          params.aiChatConfig,
          systemInstruction,
          params.messages,
          params.fetchImpl,
        );
        const metaBuffer = await pumpTokenStream(tokenStream, controller);
        const meta = metaBuffer.trim() ? parseLlmMetaOnly(metaBuffer) : parseLlmMetaOnly("");
        const enrichment = await resolveChatEnrichment({
          meta,
          snapshot: params.snapshot,
          locale: params.locale,
          authenticated: params.authenticated,
          availabilityLoader: params.availabilityLoader,
          logger: params.logger,
        });
        controller.enqueue(formatSseEvent("done", enrichment));
      } catch (err) {
        if (err instanceof LlmQuotaExceededError) {
          const active = params.onQuotaExceeded ? await params.onQuotaExceeded(err) : null;
          const disabledUntil = active?.disabledUntilIso ?? new Date(err.retryUntilMs).toISOString();
          params.logger?.error({ err, disabledUntil }, "Gemini quota exceeded during AI chat stream");
          controller.enqueue(
            formatSseEvent("error", {
              error: getQuotaExceededMessage(params.locale),
              code: "QUOTA_EXCEEDED",
              disabledUntil,
            }),
          );
          return;
        }
        params.logger?.error({ err }, "AI chat stream failed");
        controller.enqueue(
          formatSseEvent("error", { error: getUnavailableMessage(params.locale) }),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(sseStream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
