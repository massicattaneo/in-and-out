import { parseAiStructuredJson } from "./aiResponseParser.js";
import {
  OUR_COMPANY_NIF,
  type InvoiceAiConfig,
  type InvoiceAiExtractionResult,
} from "./invoiceTypes.js";

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}

const DEFAULT_GEMINI_INVOICE_MODEL = "gemini-3.5-flash-lite";
const MAX_AI_INVOICE_BYTES = 15 * 1024 * 1024;

function buildGeminiInvoiceRequestBody(
  fileBuffer: Buffer,
  mimeType: string,
  model: string,
): string {
  const prompt = [
    "Extract Spanish/EU supplier invoice fields as a single JSON object (not an array).",
    `Ignore buyer NIF ${OUR_COMPANY_NIF} (HIDIME BELLEZA S.L.) and any buyer emails/phones (@inandoutbelleza.* / @hidime.*).`,
    "Return JSON with keys: invoiceDate (YYYY-MM-DD or null), invoiceNumber (string or null),",
    "supplierName (string or null), supplierNif (string or null),",
    "supplierEmail (supplier billing/contact email or null), supplierPhone (supplier phone or null),",
    "supplierWhatsapp (supplier WhatsApp number if explicitly shown, else null), supplierWebsite (supplier website URL or null),",
    "baseEur (number or null), vatRate (number 0/4/10/21 or null), vatEur (number or null),",
    "irpfEur (positive number or null), totalEur (number or null),",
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
              data: fileBuffer.toString("base64"),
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

/**
 * Extracts structured supplier invoice metadata directly from a PDF/image buffer using Gemini.
 */
export async function extractInvoiceWithGemini(
  fileBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiConfig,
): Promise<InvoiceAiExtractionResult> {
  if (!config.apiKey) {
    return { ok: false, error: "GEMINI_API_KEY no configurada en el servidor." };
  }
  if (fileBuffer.byteLength === 0 || fileBuffer.byteLength > MAX_AI_INVOICE_BYTES) {
    return { ok: false, error: "El archivo está vacío o supera el límite de 15 MB para IA." };
  }

  const model = config.model || DEFAULT_GEMINI_INVOICE_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: buildGeminiInvoiceRequestBody(fileBuffer, mimeType, model),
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
