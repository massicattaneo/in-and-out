import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  isPureOcrModel,
  isVisionCapableOllamaModel,
  normalizeOcrTextForParsing,
  parseAiStructuredJson,
} from "./aiResponseParser.js";
import {
  OUR_COMPANY_NIF,
  type InvoiceAiFallbackConfig,
  type InvoiceAiFallbackResult,
  type ParsedSupplierInvoiceData,
} from "./invoiceTypes.js";
import { extractTextFromPdfBuffer, renderInvoiceToPngBuffers } from "./pdfRendering.js";
import { parseSpanishInvoiceText } from "./vatAnalysis.js";

interface OllamaChatResponse {
  message?: { content?: string };
  response?: string;
}

interface OllamaVisionOcrParams {
  pdfBuffer: Buffer;
  mimeType: string;
  baseUrl: string;
  model: string;
  structuringModel?: string;
}

function pickDefined<T>(
  primary: T | null | undefined,
  fallback: T | null | undefined,
): T | null | undefined {
  return primary ?? fallback;
}

function buildOllamaTextStructuringPrompt(rawText: string): string {
  const compactText =
    rawText.length <= 4_500
      ? rawText
      : `${rawText.slice(0, 2_200)}\n\n[...]\n\n${rawText.slice(-2_300)}`;

  return [
    "Extract Spanish/EU supplier invoice fields from the invoice text below as a single JSON object (not an array).",
    `Ignore buyer NIF ${OUR_COMPANY_NIF} (HIDIME BELLEZA S.L.).`,
    "Return strictly JSON with keys: invoiceDate (YYYY-MM-DD or null), invoiceNumber (string or null),",
    "supplierName (string or null), supplierNif (string or null), baseEur (number or null),",
    "vatRate (number 0/4/10/21 or null), vatEur (number or null), irpfEur (positive number or null), totalEur (number or null),",
    "vatLines (array of {rate, baseEur, vatEur}, or empty array [] if single/no VAT).",
    "",
    "INVOICE TEXT:",
    compactText,
  ].join("\n");
}

function formatOllamaConnectionError(
  err: unknown,
  baseUrl: string,
  timeoutMessage: string,
): string {
  if (err instanceof Error && err.name === "AbortError") {
    return timeoutMessage;
  }
  if (err instanceof Error) {
    return `No se pudo conectar con Ollama en ${baseUrl}: ${err.message}`;
  }
  return `Error de red al conectar con Ollama en ${baseUrl}.`;
}

async function callOllamaTextStructuring(
  rawText: string,
  baseUrl: string,
  model: string,
): Promise<InvoiceAiFallbackResult> {
  const prompt = buildOllamaTextStructuringPrompt(rawText);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        keep_alive: "10m",
        options: { temperature: 0, num_ctx: 4096, num_predict: 350 },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return {
        ok: false,
        error: `Ollama (${response.status}): ${errText.slice(0, 180) || response.statusText}`,
      };
    }

    const payload = (await response.json()) as OllamaChatResponse;
    const responseText = (payload.message?.content ?? payload.response ?? "").trim();
    if (!responseText) {
      return { ok: false, error: "Ollama devolvió una respuesta vacía." };
    }

    return parseAiStructuredJson(responseText, "Ollama");
  } catch (err) {
    return {
      ok: false,
      error: formatOllamaConnectionError(
        err,
        baseUrl,
        "Tiempo de espera agotado al llamar a Ollama (120s).",
      ),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function recognizeSinglePageWithOllama(
  pagePng: Buffer,
  baseUrl: string,
  model: string,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        keep_alive: "10m",
        options: { temperature: 0 },
        messages: [
          {
            role: "user",
            content: "Text Recognition:",
            images: [pagePng.toString("base64")],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return {
        ok: false,
        error: `Ollama OCR (${response.status}): ${errText.slice(0, 180) || response.statusText}`,
      };
    }

    const payload = (await response.json()) as OllamaChatResponse;
    return { ok: true, text: (payload.message?.content ?? payload.response ?? "").trim() };
  } catch (err) {
    return {
      ok: false,
      error: formatOllamaConnectionError(
        err,
        baseUrl,
        "Tiempo de espera agotado al ejecutar OCR en Ollama (120s).",
      ),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function extractOcrPagesWithOllama(
  pngPages: readonly Buffer[],
  baseUrl: string,
  model: string,
): Promise<{ ok: true; texts: string[] } | { ok: false; error: string }> {
  const pageTexts: string[] = [];
  for (const pagePng of pngPages) {
    const pageResult = await recognizeSinglePageWithOllama(pagePng, baseUrl, model);
    if (!pageResult.ok) return pageResult;
    if (pageResult.text) pageTexts.push(pageResult.text);
  }
  return { ok: true, texts: pageTexts };
}

function toPartialParsedFields(
  parsed: ParsedSupplierInvoiceData,
): Partial<ParsedSupplierInvoiceData> {
  return {
    invoiceDateMs: parsed.invoiceDateMs,
    invoiceNumber: parsed.invoiceNumber,
    supplierName: parsed.supplierName,
    supplierNif: parsed.supplierNif,
    baseEur: parsed.baseEur,
    vatRate: parsed.vatRate,
    vatEur: parsed.vatEur,
    irpfEur: parsed.irpfEur,
    totalEur: parsed.totalEur,
    vatProfile: parsed.vatProfile,
    vatLines: parsed.vatLines,
    usedAiFallback: true,
  };
}

function mergeStructuredOcrFields(
  baseFields: Partial<ParsedSupplierInvoiceData>,
  structuredFields: Partial<ParsedSupplierInvoiceData>,
): Partial<ParsedSupplierInvoiceData> {
  const vatLines =
    structuredFields.vatLines && structuredFields.vatLines.length > 0
      ? structuredFields.vatLines
      : baseFields.vatLines;

  return {
    ...baseFields,
    invoiceDateMs: pickDefined(structuredFields.invoiceDateMs, baseFields.invoiceDateMs),
    invoiceNumber: pickDefined(structuredFields.invoiceNumber, baseFields.invoiceNumber),
    supplierName: pickDefined(structuredFields.supplierName, baseFields.supplierName),
    supplierNif: pickDefined(structuredFields.supplierNif, baseFields.supplierNif),
    baseEur: pickDefined(structuredFields.baseEur, baseFields.baseEur),
    vatRate: pickDefined(structuredFields.vatRate, baseFields.vatRate),
    vatEur: pickDefined(structuredFields.vatEur, baseFields.vatEur),
    irpfEur: pickDefined(structuredFields.irpfEur, baseFields.irpfEur),
    totalEur: pickDefined(structuredFields.totalEur, baseFields.totalEur),
    vatLines,
    usedAiFallback: true,
  };
}

async function runOllamaVisionOcrExtraction(
  params: OllamaVisionOcrParams,
): Promise<InvoiceAiFallbackResult> {
  const pngPages = await renderInvoiceToPngBuffers(params.pdfBuffer, params.mimeType, 3);
  if (pngPages.length === 0) {
    return {
      ok: false,
      error:
        "No se pudieron renderizar las páginas del PDF a imagen para OCR local (instala poppler/pdftoppm o usa macOS sips).",
    };
  }

  const ocrResult = await extractOcrPagesWithOllama(pngPages, params.baseUrl, params.model);
  if (!ocrResult.ok) return ocrResult;

  const combinedOcr = normalizeOcrTextForParsing(ocrResult.texts.join("\n\n"));
  if (combinedOcr.length < 10) {
    return {
      ok: false,
      error: `El modelo OCR (${params.model}) no devolvió texto legible de esta factura.`,
    };
  }

  const parsed = parseSpanishInvoiceText(combinedOcr, undefined, pngPages.length);
  const baseFields = toPartialParsedFields(parsed);

  // Optional 2nd stage: if a separate local text-structuring model is configured and fields are incomplete
  if (params.structuringModel && parsed.extractionStatus !== "parsed") {
    const structured = await callOllamaTextStructuring(
      combinedOcr,
      params.baseUrl,
      params.structuringModel,
    );
    if (structured.ok) {
      return { ok: true, data: mergeStructuredOcrFields(baseFields, structured.data) };
    }
  }

  return { ok: true, data: baseFields };
}

export async function runOllamaInvoiceExtraction(
  pdfBuffer: Buffer,
  mimeType: string,
  config: InvoiceAiFallbackConfig,
): Promise<InvoiceAiFallbackResult> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  // Dedicated OCR models (e.g. glm-ocr) always work visually on rendered page images
  if (isPureOcrModel(model)) {
    return runOllamaVisionOcrExtraction({
      pdfBuffer,
      mimeType,
      baseUrl,
      model,
      structuringModel: config.ollamaStructuringModel,
    });
  }

  const { text } = await extractTextFromPdfBuffer(pdfBuffer);
  const trimmedText = text.trim();
  if (trimmedText.length < 20) {
    if (isVisionCapableOllamaModel(model)) {
      return runOllamaVisionOcrExtraction({
        pdfBuffer,
        mimeType,
        baseUrl,
        model,
        structuringModel: config.ollamaStructuringModel,
      });
    }
    return {
      ok: false,
      error:
        "Este PDF parece una imagen escaneada sin texto seleccionable. Configura un modelo OCR/visión en Ollama (ej. OLLAMA_MODEL=glm-ocr) o Gemini.",
    };
  }

  return callOllamaTextStructuring(trimmedText, baseUrl, model);
}
