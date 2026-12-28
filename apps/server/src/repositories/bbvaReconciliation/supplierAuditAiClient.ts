import type { SupplierAuditItem } from "@in-and-out/domain";
import { z } from "zod";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const aiAuditResponseSchema = z.object({
  executiveSummary: z.string().trim().min(1).max(600),
  priorityActions: z.array(z.string().trim().min(1).max(240)).max(8).default([]),
  supplierInsights: z
    .array(
      z.object({
        supplierKey: z.string().trim().min(1),
        insight: z.string().trim().min(1).max(260),
      }),
    )
    .max(50)
    .default([]),
});

export interface SupplierAuditAiResult {
  summary: string | null;
  priorityActions: string[];
  insightsByKey: Map<string, string>;
  error: string | null;
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}

function formatDateShort(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function buildCompactAuditContext(year: number, suppliers: readonly SupplierAuditItem[]) {
  const withIssues = suppliers.filter((s) => s.status !== "balanced").slice(0, 35);
  return {
    year,
    totalSuppliers: suppliers.length,
    suppliersWithIssuesCount: suppliers.filter((s) => s.status !== "balanced").length,
    suppliers: withIssues.map((s) => ({
      supplierKey: s.supplierKey,
      supplierName: s.supplierName,
      status: s.status,
      bbvaCount: s.bbvaCount,
      bbvaTotalEur: s.bbvaTotalEur,
      invoicesCount: s.invoicesCount,
      invoicesTotalEur: s.invoicesTotalEur,
      deltaEur: s.deltaEur,
      unmatchedBbva: s.unmatchedBbva.slice(0, 6).map((b) => ({
        date: formatDateShort(b.date),
        amountEur: b.amountEur,
        partialMissingEur: b.partialMissingEur,
      })),
      unlinkedInvoices: s.unlinkedInvoices.slice(0, 6).map((i) => ({
        date: formatDateShort(i.date),
        invoiceNumber: i.invoiceNumber,
        totalEur: i.totalEur,
      })),
    })),
  };
}

function buildAuditPrompt(year: number, suppliers: readonly SupplierAuditItem[]): string {
  const payload = buildCompactAuditContext(year, suppliers);
  return [
    "Eres un asesor financiero para In&Out Belleza (HIDIME BELLEZA S.L., Málaga).",
    `Analiza este resumen anual (${year}) por proveedor entre pagos BBVA y facturas recibidas.`,
    "Identifica: 1) facturas faltantes por reclamar (incluso meses faltantes en proveedores recurrentes),",
    "2) posibles sobrepagos (cuando BBVA paga más que la factura emitida),",
    "3) facturas sin salida BBVA (posible pago en efectivo, duplicado, abono pendiente o impago).",
    "Responde estrictamente en español con un único objeto JSON:",
    '{ "executiveSummary": "2-3 frases claras y accionables",',
    '  "priorityActions": ["máximo 6 acciones concretas ordenadas por impacto en euros"],',
    '  "supplierInsights": [{ "supplierKey": "...", "insight": "1 frase breve y concreta para ese proveedor" }] }',
    "",
    "DATOS:",
    JSON.stringify(payload),
  ].join("\n");
}

function stripJsonFence(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return cleaned.trim();
}

function parseGeminiAuditResponse(rawText: string): SupplierAuditAiResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonFence(rawText));
  } catch {
    return {
      summary: null,
      priorityActions: [],
      insightsByKey: new Map(),
      error: "Gemini devolvió un JSON no válido para el informe.",
    };
  }

  const parsed = aiAuditResponseSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      summary: null,
      priorityActions: [],
      insightsByKey: new Map(),
      error: "Formato inesperado en el análisis de Gemini.",
    };
  }

  const insightsByKey = new Map<string, string>();
  for (const item of parsed.data.supplierInsights) {
    insightsByKey.set(item.supplierKey, item.insight);
  }
  return {
    summary: parsed.data.executiveSummary,
    priorityActions: parsed.data.priorityActions,
    insightsByKey,
    error: null,
  };
}

function emptyAiResult(error: string | null = null): SupplierAuditAiResult {
  return { summary: null, priorityActions: [], insightsByKey: new Map(), error };
}

function buildGeminiAuditBody(prompt: string, model: string): string {
  return JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      ...(model.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });
}

function readGeminiCandidateText(payload: GeminiResponsePayload): string | null {
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text ? text : null;
}

async function requestGeminiAuditText(
  prompt: string,
  apiKey: string,
  model: string,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: buildGeminiAuditBody(prompt, model),
    });

    if (!response.ok) {
      return { ok: false, error: `No se pudo generar el análisis IA (HTTP ${response.status}).` };
    }
    const rawText = readGeminiCandidateText((await response.json()) as GeminiResponsePayload);
    return rawText
      ? { ok: true, text: rawText }
      : { ok: false, error: "Gemini devolvió una respuesta vacía para el informe." };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      error: isTimeout
        ? "Tiempo de espera agotado al generar el análisis IA."
        : "Error de conexión al generar el análisis IA.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runSupplierAnnualAuditAi(params: {
  year: number;
  suppliers: readonly SupplierAuditItem[];
  config?: EmailInvoicesEnvConfig;
}): Promise<SupplierAuditAiResult> {
  const apiKey = params.config?.geminiApiKey;
  if (!apiKey) return emptyAiResult();

  if (!params.suppliers.some((s) => s.status !== "balanced")) {
    return {
      summary: `Todos los proveedores de ${params.year} están cuadrados sin incidencias pendientes.`,
      priorityActions: [],
      insightsByKey: new Map(),
      error: null,
    };
  }

  const model = params.config?.geminiModel || DEFAULT_GEMINI_MODEL;
  const result = await requestGeminiAuditText(
    buildAuditPrompt(params.year, params.suppliers),
    apiKey,
    model,
  );
  return result.ok ? parseGeminiAuditResponse(result.text) : emptyAiResult(result.error);
}
