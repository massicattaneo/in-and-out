import { parseAiStructuredJson } from "./aiResponseParser.js";
import {
  OUR_COMPANY_NIF,
  resolveAiProvider,
  type InvoiceAiFallbackConfig,
  type InvoiceAiFallbackResult,
  type ParsedSupplierInvoiceData,
} from "./invoiceTypes.js";
import { runOllamaInvoiceExtraction } from "./ollamaExtractor.js";

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}

function buildGeminiInvoiceRequestBody(pdfBuffer: Buffer, mimeType: string, model: string): string {
  const prompt = [
    "Extract Spanish/EU supplier invoice fields as a single JSON object (not an array).",
    `Ignore buyer NIF ${OUR_COMPANY_NIF} (HIDIME BELLEZA S.L.).`,
    "Return JSON with keys: invoiceDate (YYYY-MM-DD or null), invoiceNumber (string or null),",
    "supplierName (string or null), supplierNif (string or null), baseEur (number or null),",
    "vatRate (number 0/4/10/21 or null), vatEur (number or null), irpfEur (positive number or null), totalEur (number or null),",
    "vatLines (array of {rate, baseEur, vatEur}, or empty array [] if single/no VAT).",
  ].join(" ");

  return JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType || "application/pdf",
              data: pdfBuffer.toString("base64"),
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      ...(model.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });
}

async function formatGeminiHttpError(response: Response): Promise<string> {
  const errBody = (await response.json().catch(() => null)) as {
    error?: { message?: string; status?: string };
  } | null;
  const detail = errBody?.error?.message || response.statusText || `HTTP ${response.status}`;
  return `Gemini (${response.status}): ${detail}`;
}

function formatGeminiConnectionError(err: unknown): string {
  if (err instanceof Error && err.name === "AbortError") {
    return "Tiempo de espera agotado al llamar a Gemini (45s).";
  }
  return err instanceof Error ? err.message : "Error de red al conectar con Gemini.";
}

function extractGeminiResponseText(
  payload: GeminiGenerateContentResponse,
): { ok: true; text: string } | { ok: false; error: string } {
  const candidate = payload.candidates?.[0];
  const rawText = candidate?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    const reason = candidate?.finishReason ?? "empty";
    return { ok: false, error: `Gemini devolvió una respuesta vacía (${reason}).` };
  }
  return { ok: true, text: rawText };
}

async function callGeminiInvoiceExtraction(
  pdfBuffer: Buffer,
  mimeType: string,
  apiKey: string,
  model: string,
): Promise<InvoiceAiFallbackResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: buildGeminiInvoiceRequestBody(pdfBuffer, mimeType, model),
    });

    if (!response.ok) {
      return { ok: false, error: await formatGeminiHttpError(response) };
    }

    const payload = (await response.json()) as GeminiGenerateContentResponse;
    const extracted = extractGeminiResponseText(payload);
    if (!extracted.ok) return extracted;

    return parseAiStructuredJson(extracted.text, "Gemini");
  } catch (err) {
    return { ok: false, error: formatGeminiConnectionError(err) };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Detailed AI extraction (Ollama local or Gemini API) returning either parsed fields or a human-readable error.
 */
export async function runInvoiceAiFallbackDetailed(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<InvoiceAiFallbackResult> {
  if (!config.enabled) {
    return { ok: false, error: "Extracción IA desactivada." };
  }
  if (resolveAiProvider(config) === "ollama") {
    return runOllamaInvoiceExtraction(pdfBuffer, mimeType, config);
  }
  if (!config.apiKey) {
    return { ok: false, error: "IA desactivada o GEMINI_API_KEY no configurada." };
  }
  if (pdfBuffer.byteLength === 0 || pdfBuffer.byteLength > 15 * 1024 * 1024) {
    return { ok: false, error: "El PDF está vacío o supera el límite de 15 MB para IA." };
  }

  return callGeminiInvoiceExtraction(
    pdfBuffer,
    mimeType,
    config.apiKey,
    config.model || "gemini-3.5-flash-lite",
  );
}

/**
 * Optional ENV-gated Gemini multimodal fallback for scanned/image PDFs where `unpdf` finds
 * insufficient text. Disabled by default (`INVOICE_AI_FALLBACK_ENABLED !== "true"`).
 */
export async function runInvoiceAiFallback(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<Partial<ParsedSupplierInvoiceData> | null> {
  const res = await runInvoiceAiFallbackDetailed(pdfBuffer, mimeType, config);
  return res.ok ? res.data : null;
}
