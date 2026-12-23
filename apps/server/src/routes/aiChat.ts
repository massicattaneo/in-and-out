import type { Context, Hono } from "hono";
import type { AiChatEnvConfig } from "../config/env.js";
import { fetchBookingAvailability } from "../repositories/booking.js";
import {
  buildCatalogContext,
  buildSystemInstruction,
  createEmptyCatalogSnapshot,
  getCatalogSnapshot,
} from "./aiChat/catalogPrompt.js";
import { createSseChatResponse, resolveChatEnrichment } from "./aiChat/chatStream.js";
import {
  chatRequestSchema,
  getUnavailableMessage,
  type AiChatAvailabilityLoader,
  type AiChatResponsePayload,
  type RegisterAiChatRouteOptions,
} from "./aiChat/contracts.js";
import { requestLlmCompletion } from "./aiChat/llmClient.js";
import { parseLlmJson } from "./aiChat/llmResponseParser.js";

export type {
  AiBookingProposal,
  AiBookingProposalCenter,
  AiBookingProposalSlot,
  AiChatCard,
  AiChatResponsePayload,
  AiGiftProposal,
  AiGiftProposalTreatment,
  RegisterAiChatRouteOptions,
} from "./aiChat/contracts.js";

export function isAiChatConfigured(config?: AiChatEnvConfig): boolean {
  if (!config || !config.enabled) return false;
  if (config.provider === "ollama") {
    return Boolean(config.ollamaBaseUrl);
  }
  return Boolean(config.geminiApiKey);
}

function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}

function pruneExpiredBuckets(rateBuckets: Map<string, number[]>, cutoff: number): void {
  if (rateBuckets.size <= 2000) return;
  for (const [key, timestamps] of rateBuckets) {
    if (timestamps.every((ts) => ts <= cutoff)) {
      rateBuckets.delete(key);
    }
  }
}

function createIpRateLimiter(maxRequests: number, windowMs: number): (ip: string) => boolean {
  const rateBuckets = new Map<string, number[]>();
  return (ip: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (rateBuckets.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      rateBuckets.set(ip, recent);
      return false;
    }
    recent.push(now);
    rateBuckets.set(ip, recent);
    pruneExpiredBuckets(rateBuckets, cutoff);
    return true;
  };
}

async function resolveSessionAuthenticated(
  options: RegisterAiChatRouteOptions,
  headers: Headers,
): Promise<boolean> {
  if (!options.auth) return false;
  const session = await options.auth.api.getSession({ headers }).catch((err: unknown) => {
    options.logger?.error({ err }, "Failed to resolve session for AI chat request");
    return null;
  });
  return Boolean(session);
}

function resolveAvailabilityLoader(
  options: RegisterAiChatRouteOptions,
): AiChatAvailabilityLoader | undefined {
  if (options.fetchAvailabilityImpl) return options.fetchAvailabilityImpl;
  const db = options.db;
  if (!db) return undefined;
  return (dateStr: string, treatmentIds: readonly string[]) =>
    fetchBookingAvailability(db, dateStr, treatmentIds);
}

interface ChatPostHandlerContext {
  options: RegisterAiChatRouteOptions;
  fetchImpl: typeof fetch;
  checkRateLimit: (ip: string) => boolean;
}

async function executeAiChatRequest(
  c: Context,
  ctx: ChatPostHandlerContext,
  aiChatConfig: AiChatEnvConfig,
  parsedInput: ReturnType<typeof chatRequestSchema.parse>,
): Promise<Response> {
  const { locale, currentPath, messages, stream } = parsedInput;
  const trimmedMessages = messages.slice(-12);
  const authenticated = await resolveSessionAuthenticated(ctx.options, c.req.raw.headers);
  const snapshot = ctx.options.db
    ? await getCatalogSnapshot(ctx.options.db)
    : createEmptyCatalogSnapshot();
  const catalogContext = buildCatalogContext(snapshot, locale, authenticated, currentPath);
  const availabilityLoader = resolveAvailabilityLoader(ctx.options);

  if (stream) {
    return createSseChatResponse({
      aiChatConfig,
      catalogContext,
      locale,
      messages: trimmedMessages,
      snapshot,
      authenticated,
      fetchImpl: ctx.fetchImpl,
      availabilityLoader,
      logger: ctx.options.logger,
    });
  }

  const systemInstruction = buildSystemInstruction(catalogContext, locale, "json");
  const rawLlmText = await requestLlmCompletion(
    aiChatConfig,
    systemInstruction,
    trimmedMessages,
    ctx.fetchImpl,
  );
  const structured = parseLlmJson(rawLlmText);
  const enrichment = await resolveChatEnrichment({
    meta: structured,
    snapshot,
    locale,
    authenticated,
    availabilityLoader,
    logger: ctx.options.logger,
  });

  const payload: AiChatResponsePayload = {
    reply: structured.reply,
    ...enrichment,
  };
  return c.json(payload, 200);
}

async function handleAiChatPost(c: Context, ctx: ChatPostHandlerContext): Promise<Response> {
  const aiChatConfig = ctx.options.aiChat;
  if (!isAiChatConfigured(aiChatConfig) || !aiChatConfig) {
    return c.json({ error: "AI assistant is not configured." }, 503);
  }

  if (!ctx.checkRateLimit(getClientIp(c.req.raw.headers))) {
    return c.json(
      {
        error: "Too many requests. Please wait a moment before asking again.",
        code: "RATE_LIMITED",
      },
      429,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload." }, 400);
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Invalid chat request.", issues: parsed.error.issues }, 400);
  }

  try {
    return await executeAiChatRequest(c, ctx, aiChatConfig, parsed.data);
  } catch (error) {
    ctx.options.logger?.error({ err: error }, "AI chat request failed");
    return c.json({ error: getUnavailableMessage(parsed.data.locale) }, 502);
  }
}

/** Registers public AI Mode status and chat endpoints backed by the configured LLM (Gemini or Ollama) and real catalog data. */
export function registerAiChatRoutes(app: Hono, options: RegisterAiChatRouteOptions): void {
  const ctx: ChatPostHandlerContext = {
    options,
    fetchImpl: options.fetchImpl ?? fetch,
    checkRateLimit: createIpRateLimiter(
      options.rateLimitMaxRequests ?? 20,
      options.rateLimitWindowMs ?? 5 * 60 * 1000,
    ),
  };

  app.get("/api/ai/status", (c) => {
    return c.json({ enabled: isAiChatConfigured(options.aiChat) }, 200, {
      "Cache-Control": "public, max-age=60",
    });
  });

  app.post("/api/ai/chat", (c) => handleAiChatPost(c, ctx));
}
