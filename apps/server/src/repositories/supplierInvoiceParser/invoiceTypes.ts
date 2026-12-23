import type {
  BbvaVatProfile,
  SupplierInvoiceExtractionStatus,
  SupplierInvoiceVatLine,
} from "@in-and-out/domain";

export const OUR_COMPANY_NIF = "B93140986";

export interface InvoiceFallbackMeta {
  fromName?: string;
  fromEmail?: string;
  subject?: string;
  emailDateMs?: number;
}

export interface InvoiceAiFallbackConfig {
  enabled: boolean;
  provider?: "gemini" | "ollama";
  apiKey?: string;
  model?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  ollamaStructuringModel?: string;
}

export interface ParsedSupplierInvoiceData {
  extractionStatus: SupplierInvoiceExtractionStatus;
  invoiceDateMs: number | null;
  invoiceNumber: string | null;
  supplierName: string | null;
  supplierNif: string | null;
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  totalEur: number | null;
  vatProfile: BbvaVatProfile;
  vatLines: SupplierInvoiceVatLine[];
  pageCount: number | null;
  rawTextLength: number;
  usedAiFallback: boolean;
}

export type InvoiceAiFallbackResult =
  { ok: true; data: Partial<ParsedSupplierInvoiceData> } | { ok: false; error: string };

export function resolveAiProvider(config: InvoiceAiFallbackConfig): "gemini" | "ollama" {
  return config.provider ?? (config.ollamaBaseUrl && !config.apiKey ? "ollama" : "gemini");
}

export function isInvoiceAiConfigured(config?: InvoiceAiFallbackConfig): boolean {
  if (!config) return false;
  const provider = resolveAiProvider(config);
  if (provider === "ollama") return Boolean(config.ollamaBaseUrl);
  return Boolean(config.apiKey);
}
