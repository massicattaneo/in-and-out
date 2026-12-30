import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiChatMessage } from "./aiChatTypes";
import { createAiChatSender } from "./createAiChatSender";

function createTestSender(
  initialMessages: AiChatMessage[] = [],
  onQuotaExceeded = vi.fn(),
  onAiDisabled = vi.fn(),
) {
  return createRoot((dispose) => {
    const [messages, setMessages] = createSignal<AiChatMessage[]>(initialMessages);
    const onAfterSend = vi.fn();
    const sender = createAiChatSender({
      apiBaseUrl: () => "https://api.example.test",
      locale: () => "es",
      pathname: () => "/",
      messages,
      setMessages,
      onAfterSend,
      onQuotaExceeded,
      onAiDisabled,
    });
    return { messages, sender, onAfterSend, onQuotaExceeded, onAiDisabled, dispose };
  });
}

describe("createAiChatSender retryMessage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("removes the failed error bubble and retries without duplicating the user message", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "El asistente IA no está disponible en este momento.",
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reply: "¡Hola! Claro, te ayudo con tu cita.",
            cards: [],
            suggestedPrompts: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { messages, sender, dispose } = createTestSender();
    try {
      await sender.sendMessage("Quiero reservar depilación con hilo");

      expect(messages()).toHaveLength(2);
      expect(messages()[0]?.role).toBe("user");
      expect(messages()[1]?.error).toBe(true);

      const errorId = messages()[1]!.id;
      await sender.retryMessage(errorId);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const retryBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      expect(retryBody.messages).toEqual([
        { role: "user", content: "Quiero reservar depilación con hilo" },
      ]);

      expect(messages()).toHaveLength(2);
      expect(messages()[0]?.role).toBe("user");
      expect(messages()[0]?.content).toBe("Quiero reservar depilación con hilo");
      expect(messages()[1]?.role).toBe("assistant");
      expect(messages()[1]?.error).toBeFalsy();
      expect(messages()[1]?.content).toBe("¡Hola! Claro, te ayudo con tu cita.");
    } finally {
      dispose();
    }
  });

  it("ignores retry requests for non-error messages or when there is no preceding user message", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const { messages, sender, dispose } = createTestSender([
      { id: "e-orphan", role: "assistant", content: "Error", error: true },
    ]);
    try {
      await sender.retryMessage("e-orphan");
      await sender.retryMessage("missing-id");

      expect(fetchMock).not.toHaveBeenCalled();
      expect(messages()).toHaveLength(1);
    } finally {
      dispose();
    }
  });

  it("notifies onQuotaExceeded when the server returns QUOTA_EXCEEDED via SSE error or 503 JSON", async () => {
    const disabledUntil = "2026-12-29T08:01:00.000Z";
    const sseBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            `event: error\ndata: ${JSON.stringify({
              error: "Límite alcanzado",
              code: "QUOTA_EXCEEDED",
              disabledUntil,
            })}\n\n`,
          ),
        );
        controller.close();
      },
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(sseBody, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "Límite alcanzado",
            code: "QUOTA_EXCEEDED",
            disabledUntil,
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { messages, sender, onQuotaExceeded, dispose } = createTestSender();
    try {
      await sender.sendMessage("Primera consulta");
      expect(onQuotaExceeded).toHaveBeenCalledWith(disabledUntil);
      expect(messages().some((m) => m.error)).toBe(false);

      await sender.sendMessage("Segunda consulta");
      expect(onQuotaExceeded).toHaveBeenCalledTimes(2);
      expect(onQuotaExceeded).toHaveBeenLastCalledWith(disabledUntil);
      expect(messages().some((m) => m.error)).toBe(false);
    } finally {
      dispose();
    }
  });

  it("notifies onAiDisabled and shows error message when admin has disabled AI Mode", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "AI Mode está desactivado en este momento.",
          code: "AI_DISABLED",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { messages, sender, onAiDisabled, dispose } = createTestSender();
    try {
      await sender.sendMessage("Hola");
      expect(onAiDisabled).toHaveBeenCalledTimes(1);
      expect(messages()).toHaveLength(2);
      expect(messages()[1]?.error).toBe(true);
      expect(messages()[1]?.content).toBe("AI Mode está desactivado en este momento.");
    } finally {
      dispose();
    }
  });
});
