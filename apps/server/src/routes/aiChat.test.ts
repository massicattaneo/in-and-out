import { Hono } from "hono";
import type { Db } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isAiChatConfigured, registerAiChatRoutes } from "./aiChat.js";
import { computeNextPacificMidnightMs, parseGeminiQuotaError } from "./aiChat/quotaCooldown.js";

describe("aiChat routes", () => {
  it("reports disabled status when no LLM provider is configured", async () => {
    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: false,
        provider: "gemini",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
    });

    const statusRes = await app.request("/api/ai/status");
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({ enabled: false });

    const chatRes = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "es",
        messages: [{ role: "user", content: "Hola" }],
      }),
    });
    expect(chatRes.status).toBe(503);
  });

  it("detects configured providers accurately", () => {
    expect(
      isAiChatConfigured({
        enabled: true,
        provider: "gemini",
        geminiApiKey: "test-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      }),
    ).toBe(true);

    expect(
      isAiChatConfigured({
        enabled: true,
        provider: "ollama",
        ollamaBaseUrl: "http://127.0.0.1:11434",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      }),
    ).toBe(true);

    expect(
      isAiChatConfigured({
        enabled: false,
        provider: "gemini",
        geminiApiKey: "test-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      }),
    ).toBe(false);
  });

  it("handles Gemini structured chat responses", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: "Te recomiendo nuestro tratamiento facial iluminador.",
                      recommendedIds: { treatments: [] },
                      suggestedPrompts: ["¿Cuánto dura?", "¿Cómo reservo?"],
                      showBookingCta: true,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "gemini",
        geminiApiKey: "secret-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
      fetchImpl: fetchMock,
    });

    const statusRes = await app.request("/api/ai/status");
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({ enabled: true });

    const chatRes = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "es",
        currentPath: "/es/tratamientos",
        messages: [{ role: "user", content: "¿Qué facial me recomiendas?" }],
      }),
    });

    expect(chatRes.status).toBe(200);
    const body = (await chatRes.json()) as {
      reply: string;
      cards: unknown[];
      suggestedPrompts: string[];
      showBookingCta: boolean;
    };
    expect(body.reply).toBe("Te recomiendo nuestro tratamiento facial iluminador.");
    expect(body.cards).toEqual([]);
    expect(body.suggestedPrompts).toEqual(["¿Cuánto dura?", "¿Cómo reservo?"]);
    expect(body.showBookingCta).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
  });

  it("handles Ollama responses and enforces per-IP rate limiting", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              reply: "Our Málaga centers are open Monday to Saturday.",
              suggestedPrompts: ["Show addresses"],
              showBookingCta: false,
            }),
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "ollama",
        ollamaBaseUrl: "http://127.0.0.1:11434",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
      fetchImpl: fetchMock,
      rateLimitMaxRequests: 1,
      rateLimitWindowMs: 60_000,
    });

    const firstRes = await app.request("/api/ai/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        locale: "en",
        messages: [{ role: "user", content: "What are your opening hours?" }],
      }),
    });
    expect(firstRes.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:11434/api/chat");

    const secondRes = await app.request("/api/ai/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        locale: "en",
        messages: [{ role: "user", content: "Another question" }],
      }),
    });
    expect(secondRes.status).toBe(429);
  });

  it("gracefully caps oversized recommendedIds arrays instead of falling back to raw JSON", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: "Aquí tienes nuestros bonos destacados.",
                      recommendedIds: {
                        bonuses: ["TAR-1", "TAR-2", "TAR-3", "TAR-4", "TAR-5"],
                      },
                      bookingLookup: {
                        treatmentIds: ["TRT-1"],
                        date: "2099-05-10",
                        centerId: "salitre",
                        timePreference: "afternoon",
                      },
                      suggestedPrompts: ["P1", "P2", "P3", "P4"],
                      showBookingCta: true,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "gemini",
        geminiApiKey: "secret-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
      fetchImpl: fetchMock,
    });

    const res = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "es",
        messages: [{ role: "user", content: "¿Qué bonos tenéis?" }],
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      reply: string;
      suggestedPrompts: string[];
    };
    expect(body.reply).toBe("Aquí tienes nuestros bonos destacados.");
    expect(body.suggestedPrompts).toEqual(["P1", "P2", "P3"]);
  });

  it("streams SSE deltas cleanly and strips split <<<META>>> markers before emitting done", async () => {
    const sseChunks = [
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hola, te recomiendo " }] } }] })}\n\n`,
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "nuestro Indiba facial.\n<<<ME" }] } }] })}\n\n`,
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'TA>>>{"suggestedPrompts":["¿Cuánto dura?"],"showBookingCta":true}' }] } }] })}\n\n`,
    ];

    const streamBody = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of sseChunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(streamBody, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "gemini",
        geminiApiKey: "secret-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
      fetchImpl: fetchMock,
    });

    const res = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "es",
        stream: true,
        messages: [{ role: "user", content: "Hola" }],
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(":streamGenerateContent?alt=sse");

    const rawSse = await res.text();
    const blocks = rawSse.split("\n\n").filter(Boolean);
    let streamedText = "";
    let donePayload: { suggestedPrompts?: string[]; showBookingCta?: boolean } | null = null;

    for (const block of blocks) {
      let eventName = "";
      let dataLine = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (eventName === "delta") {
        streamedText += (JSON.parse(dataLine) as { text: string }).text;
      } else if (eventName === "done") {
        donePayload = JSON.parse(dataLine) as {
          suggestedPrompts?: string[];
          showBookingCta?: boolean;
        };
      }
    }

    expect(streamedText).toBe("Hola, te recomiendo nuestro Indiba facial.");
    expect(streamedText).not.toContain("<<<META>>>");
    expect(donePayload?.suggestedPrompts).toEqual(["¿Cuánto dura?"]);
    expect(donePayload?.showBookingCta).toBe(true);
  });

  it("resolves giftProposal with credit in SSE done event", async () => {
    const sseChunk = `data: ${JSON.stringify({
      candidates: [
        {
          content: {
            parts: [
              {
                text: `Te he preparado una tarjeta regalo para Laura.\n<<<META>>>{"giftProposal":{"treatmentIds":[],"credit":80,"recipientName":"Laura","message":"¡Feliz cumpleaños!"},"suggestedPrompts":["Añadir un facial"],"showBookingCta":false}`,
              },
            ],
          },
        },
      ],
    })}\n\n`;

    const streamBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(sseChunk));
        controller.close();
      },
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(streamBody, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "gemini",
        geminiApiKey: "secret-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
      fetchImpl: fetchMock,
    });

    const res = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "es",
        stream: true,
        messages: [{ role: "user", content: "Quiero un regalo de 80€ para Laura" }],
      }),
    });

    expect(res.status).toBe(200);
    const rawSse = await res.text();
    const doneBlock = rawSse.split("\n\n").find((b) => b.includes("event: done"));
    const dataLine = doneBlock
      ?.split("\n")
      .find((l) => l.startsWith("data:"))
      ?.slice(5)
      .trim();
    const donePayload = JSON.parse(dataLine ?? "{}") as {
      giftProposal?: { credit: number; recipientName: string; message: string; totalPrice: number };
    };

    expect(donePayload.giftProposal).toEqual({
      treatments: [],
      credit: 80,
      recipientName: "Laura",
      message: "¡Feliz cumpleaños!",
      totalPrice: 80,
    });
  });

  it("returns 400 on invalid payloads", async () => {
    const app = new Hono();
    registerAiChatRoutes(app, {
      aiChat: {
        enabled: true,
        provider: "gemini",
        geminiApiKey: "secret-key",
        geminiModel: "gemini-3.5-flash-lite",
        ollamaModel: "qwen2.5:7b",
      },
    });

    const res = await app.request("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: "es", messages: [] }),
    });
    expect(res.status).toBe(400);
  });

  describe("Gemini quota cooldown", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("disables /api/ai/status and blocks chat on Gemini 429 retryDelay, then re-enables automatically once reset time passes", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-28T22:00:00.000Z"));

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                code: 429,
                status: "RESOURCE_EXHAUSTED",
                message: "Rate limit exceeded. Please retry in 120s.",
                details: [
                  {
                    "@type": "type.googleapis.com/google.rpc.RetryInfo",
                    retryDelay: "120s",
                  },
                ],
              },
            }),
            { status: 429, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: JSON.stringify({ reply: "¡Listo, ya hemos vuelto!" }) }],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );

      const app = new Hono();
      registerAiChatRoutes(app, {
        aiChat: {
          enabled: true,
          provider: "gemini",
          geminiApiKey: "secret-key",
          geminiModel: "gemini-3.5-flash-lite",
          ollamaModel: "qwen2.5:7b",
        },
        fetchImpl: fetchMock,
      });

      const failedChat = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "es", messages: [{ role: "user", content: "Hola" }] }),
      });
      expect(failedChat.status).toBe(503);
      const failedBody = (await failedChat.json()) as {
        code?: string;
        disabledUntil?: string;
      };
      expect(failedBody.code).toBe("QUOTA_EXCEEDED");
      expect(failedBody.disabledUntil).toBe("2026-12-28T22:02:02.000Z");

      const statusDuringCooldown = await app.request("/api/ai/status");
      expect(statusDuringCooldown.status).toBe(200);
      expect(await statusDuringCooldown.json()).toEqual({
        enabled: false,
        reason: "quota_exceeded",
        disabledUntil: "2026-12-28T22:02:02.000Z",
      });

      // Subsequent chat while in cooldown short-circuits without calling Gemini again.
      const blockedChat = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "es", messages: [{ role: "user", content: "Otra vez" }] }),
      });
      expect(blockedChat.status).toBe(503);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Advance past reset time -> AI Mode re-enables automatically.
      vi.setSystemTime(new Date("2026-12-28T22:02:03.000Z"));
      const statusRecovered = await app.request("/api/ai/status");
      expect(await statusRecovered.json()).toEqual({ enabled: true });

      const recoveredChat = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: "es", messages: [{ role: "user", content: "Hola" }] }),
      });
      expect(recoveredChat.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("disables until next Pacific midnight on daily quota exhaustion during SSE streaming", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-28T22:30:00.000Z"));

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 429,
              status: "RESOURCE_EXHAUSTED",
              message: "You exceeded your current quota, please check your plan and billing.",
              details: [
                {
                  "@type": "type.googleapis.com/google.rpc.QuotaFailure",
                  violations: [
                    {
                      quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
                    },
                  ],
                },
                {
                  "@type": "type.googleapis.com/google.rpc.RetryInfo",
                  retryDelay: "42s",
                },
              ],
            },
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        ),
      );

      const app = new Hono();
      registerAiChatRoutes(app, {
        aiChat: {
          enabled: true,
          provider: "gemini",
          geminiApiKey: "secret-key",
          geminiModel: "gemini-3.5-flash-lite",
          ollamaModel: "qwen2.5:7b",
        },
        fetchImpl: fetchMock,
      });

      const streamRes = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale: "es",
          stream: true,
          messages: [{ role: "user", content: "Hola" }],
        }),
      });

      expect(streamRes.status).toBe(200);
      const rawSse = await streamRes.text();
      expect(rawSse).toContain("event: error");
      expect(rawSse).toContain('"code":"QUOTA_EXCEEDED"');
      // Dec 29 00:00 PST = 2026-12-29T08:00:00Z + 1 min safety buffer
      expect(rawSse).toContain('"disabledUntil":"2026-12-29T08:01:00.000Z"');

      const statusRes = await app.request("/api/ai/status");
      expect(await statusRes.json()).toEqual({
        enabled: false,
        reason: "quota_exceeded",
        disabledUntil: "2026-12-29T08:01:00.000Z",
      });
    });

    it("computes Pacific midnight accurately across PST and PDT and parses Retry-After dates", () => {
      const winterReset = computeNextPacificMidnightMs(Date.parse("2026-12-28T22:30:00.000Z"));
      expect(new Date(winterReset).toISOString()).toBe("2026-12-29T08:01:00.000Z");

      const summerReset = computeNextPacificMidnightMs(Date.parse("2026-07-15T20:00:00.000Z"));
      expect(new Date(summerReset).toISOString()).toBe("2026-07-16T07:01:00.000Z");

      const nowMs = Date.parse("2026-12-28T22:00:00.000Z");
      const res = new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', {
        status: 429,
        headers: { "Retry-After": "Tue, 29 Dec 2026 03:30:00 GMT" },
      });
      const parsed = parseGeminiQuotaError(res, '{"error":{"status":"RESOURCE_EXHAUSTED"}}', nowMs);
      expect(parsed).not.toBeNull();
      expect(new Date(parsed!.retryUntilMs).toISOString()).toBe("2026-12-29T03:30:02.000Z");
    });
  });

  describe("Admin settings toggle", () => {
    it("disables /api/ai/status and blocks /api/ai/chat when aiModeEnabled is false in settings, then re-enables when toggled back", async () => {
      let settingsDoc: { aiModeEnabled?: boolean } | null = { aiModeEnabled: false };
      const emptyCursor = {
        sort: () => emptyCursor,
        limit: () => emptyCursor,
        project: () => emptyCursor,
        toArray: async () => [],
        next: async () => null,
      };
      const mockDb = {
        collection: (name: string) => ({
          findOne: async () => (name === "settings" ? settingsDoc : null),
          find: () => emptyCursor,
        }),
      } as unknown as Db;

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify({ reply: "¡Hola! ¿En qué te puedo ayudar?" }) }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const app = new Hono();
      registerAiChatRoutes(app, {
        db: mockDb,
        aiChat: {
          enabled: true,
          provider: "gemini",
          geminiApiKey: "secret-key",
          geminiModel: "gemini-3.5-flash-lite",
          ollamaModel: "qwen2.5:7b",
        },
        fetchImpl: fetchMock,
      });

      const disabledStatus = await app.request("/api/ai/status");
      expect(disabledStatus.status).toBe(200);
      expect(await disabledStatus.json()).toEqual({
        enabled: false,
        reason: "disabled_by_admin",
      });

      const blockedChat = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale: "es",
          messages: [{ role: "user", content: "Hola" }],
        }),
      });
      expect(blockedChat.status).toBe(503);
      expect(await blockedChat.json()).toEqual({
        error: "AI Mode está desactivado en este momento.",
        code: "AI_DISABLED",
      });
      expect(fetchMock).not.toHaveBeenCalled();

      settingsDoc = { aiModeEnabled: true };

      const enabledStatus = await app.request("/api/ai/status");
      expect(enabledStatus.status).toBe(200);
      expect(await enabledStatus.json()).toEqual({ enabled: true });

      const allowedChat = await app.request("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale: "es",
          messages: [{ role: "user", content: "Hola" }],
        }),
      });
      expect(allowedChat.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
