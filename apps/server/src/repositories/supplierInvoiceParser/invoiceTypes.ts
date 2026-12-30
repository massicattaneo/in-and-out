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

export interface InvoiceAiConfig {
  apiKey?: string;
  model?: string;
}

export interface ParsedSupplierInvoiceData {
  extractionStatus: SupplierInvoiceExtractionStatus;
  invoiceDateMs: number | null;
  invoiceNumber: string | null;
  supplierName: string | null;
  supplierNif: string | null;
  supplierEmail?: string | null;
  supplierPhone?: string | null;
  supplierWhatsapp?: string | null;
  supplierWebsite?: string | null;
  baseEur: number | null;
  vatRate: number | null;
  vatEur: number | null;
  irpfEur: number | null;
  totalEur: number | null;
  vatProfile: BbvaVatProfile;
  vatLines: SupplierInvoiceVatLine[];
  pageCount: number | null;
}

export type InvoiceAiExtractionResult =
  | { ok: true; data: Partial<ParsedSupplierInvoiceData> }
  | { ok: false; error: string };

export function isInvoiceAiConfigured(config?: InvoiceAiConfig): boolean {
  return Boolean(config?.apiKey);
}
