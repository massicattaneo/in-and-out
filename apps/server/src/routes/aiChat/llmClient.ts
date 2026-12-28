import { stripTrailingSlashes } from "@in-and-out/domain";
import type { AiChatEnvConfig } from "../../config/env.js";
import type { AiChatMessage } from "./contracts.js";
import { parseGeminiQuotaError } from "./quotaCooldown.js";

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

interface OllamaResponsePayload {
  message?: { content?: string };
  response?: string;
}

function extractGeminiPartsText(payload: GeminiResponsePayload): string {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!parts) return "";
  return parts.map((part) => part.text ?? "").join("");
}

function buildGeminiContents(messages: readonly AiChatMessage[]) {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
}

async function* iterateStreamLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        yield line;
        newlineIdx = buffer.indexOf("\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function extractGeminiSseChunk(line: string): string {
  if (!line.startsWith("data:")) return "";
  const payload = line.slice(5).trim();
  if (!payload || payload === "[DONE]") return "";
  try {
    const parsed = JSON.parse(payload) as GeminiResponsePayload;
    return extractGeminiPartsText(parsed);
  } catch {
    return "";
  }
}

function extractOllamaNdjsonChunk(line: string): string {
  if (!line) return "";
  try {
    const parsed = JSON.parse(line) as OllamaResponsePayload;
    return parsed.message?.content ?? parsed.response ?? "";
  } catch {
    return "";
  }
}

async function callGeminiChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): Promise<string> {
  const model = config.geminiModel || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.geminiApiKey ?? "")}`;

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: buildGeminiContents(messages),
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const quotaErr = parseGeminiQuotaError(res, detail);
    if (quotaErr) throw quotaErr;
    throw new Error(`Gemini HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }

  const parsed = (await res.json()) as GeminiResponsePayload;
  const text = extractGeminiPartsText(parsed).trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return text;
}

async function callOllamaChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): Promise<string> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  const res = await fetchImpl(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: { temperature: 0.4 },
      messages: [
        { role: "system", content: systemInstruction },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }

  const parsed = (await res.json()) as OllamaResponsePayload;
  const text = (parsed.message?.content ?? parsed.response ?? "").trim();
  if (!text) {
    throw new Error("Ollama returned an empty response.");
  }
  return text;
}

async function* streamGeminiChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): AsyncGenerator<string> {
  const model = config.geminiModel || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.geminiApiKey ?? "")}`;

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: buildGeminiContents(messages),
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const quotaErr = parseGeminiQuotaError(res, detail);
    if (quotaErr) throw quotaErr;
    throw new Error(`Gemini stream HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }
  if (!res.body) {
    throw new Error("Gemini stream returned an empty body.");
  }

  for await (const line of iterateStreamLines(res.body)) {
    const chunkText = extractGeminiSseChunk(line);
    if (chunkText) yield chunkText;
  }
}

async function* streamOllamaChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): AsyncGenerator<string> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  const res = await fetchImpl(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      options: { temperature: 0.4 },
      messages: [
        { role: "system", content: systemInstruction },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama stream HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }
  if (!res.body) {
    throw new Error("Ollama stream returned an empty body.");
  }

  for await (const line of iterateStreamLines(res.body)) {
    const chunkText = extractOllamaNdjsonChunk(line);
    if (chunkText) yield chunkText;
  }
}

export function requestLlmCompletion(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): Promise<string> {
  if (config.provider === "ollama") {
    return callOllamaChat(config, systemInstruction, messages, fetchImpl);
  }
  return callGeminiChat(config, systemInstruction, messages, fetchImpl);
}

export function openLlmTokenStream(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: readonly AiChatMessage[],
  fetchImpl: typeof fetch,
): AsyncGenerator<string> {
  if (config.provider === "ollama") {
    return streamOllamaChat(config, systemInstruction, messages, fetchImpl);
  }
  return streamGeminiChat(config, systemInstruction, messages, fetchImpl);
}
