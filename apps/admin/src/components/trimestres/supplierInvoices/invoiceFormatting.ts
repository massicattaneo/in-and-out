import {
  computeVatLineAmount,
  inferSpanishVatRate,
  SPANISH_VAT_RATES,
  type AdminListSupplierInvoicesResponse,
  type BbvaVatProfile,
  type SupplierInvoice,
  type SupplierInvoiceMailbox,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";

export type InvoiceFilterTab =
  "all" | "pending_review" | "confirmed" | "unlinked" | "missing_attachment" | "discarded";

export interface VatLineDraft {
  rate: number;
  baseEur: string;
  vatEur: string;
}

export interface BatchAiProgress {
  current: number;
  total: number;
  succeeded: number;
  failed: number;
  done: boolean;
  cancelled: boolean;
}

export interface BatchUploadProgress {
  current: number;
  total: number;
  succeeded: number;
  failed: number;
  done: boolean;
  failedFiles: { name: string; error: string }[];
}

export type InvoiceCounts = AdminListSupplierInvoicesResponse["counts"];

export interface InvoiceFormSnapshot {
  supplier: string;
  nif: string;
  invoiceNumber: string;
  date: string;
  profile: BbvaVatProfile;
  base: string;
  vat: string;
  irpf: string;
  total: string;
  vatLines: VatLineDraft[];
}

export const EMPTY_INVOICE_COUNTS: InvoiceCounts = {
  all: 0,
  pendingReview: 0,
  confirmed: 0,
  unlinked: 0,
  missingAttachment: 0,
  discarded: 0,
};

export const VAT_PROFILE_LABELS: Record<BbvaVatProfile, string> = {
  standard_21: "IVA 21%",
  reduced_10: "IVA 10%",
  super_reduced_4: "IVA 4%",
  rent_21_irpf_19: "Alquiler (21% - 19% IRPF)",
  professional_21_irpf_15: "Profesional (21% - 15% IRPF)",
  intra_eu_isp: "Intracomunitaria (ISP 0%)",
  exempt_0: "Exento 0%",
  non_deductible: "No deducible",
};

export const MAILBOX_LABELS: Record<SupplierInvoiceMailbox, string> = {
  facturas: "facturas@",
  info: "info@",
  manual: "Manual",
};

export function formatEur(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function formatDateEs(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function toDateInputValue(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromDateInputValue(raw: string): number | null {
  if (!raw) return null;
  const parts = raw.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!, 12, 0, 0);
}

export function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : null;
}

export function filterSupplierInvoices(
  items: SupplierInvoice[],
  tab: InvoiceFilterTab,
  mailbox: SupplierInvoiceMailbox | "all",
): SupplierInvoice[] {
  return items.filter((inv) => {
    if (mailbox !== "all" && inv.mailbox !== mailbox) return false;
    if (tab === "all") return inv.status !== "discarded";
    if (tab === "unlinked") return inv.status !== "discarded" && inv.linkedBbvaIds.length === 0;
    return inv.status === tab;
  });
}

export function toInvoiceFormSnapshot(inv: SupplierInvoice): InvoiceFormSnapshot {
  return {
    supplier: inv.supplierName ?? inv.fromName ?? "",
    nif: inv.supplierNif ?? "",
    invoiceNumber: inv.invoiceNumber ?? "",
    date: toDateInputValue(inv.invoiceDateMs ?? inv.emailDateMs),
    profile: inv.vatProfile,
    base: inv.baseEur !== null ? String(inv.baseEur) : "",
    vat: inv.vatEur !== null ? String(inv.vatEur) : "",
    irpf: inv.irpfEur !== null ? String(inv.irpfEur) : "",
    total: inv.totalEur !== null ? String(inv.totalEur) : "",
    vatLines: inv.vatLines.map((l) => ({
      rate: l.rate,
      baseEur: String(l.baseEur),
      vatEur: String(l.vatEur),
    })),
  };
}

export function appendVatLineDraft(
  current: VatLineDraft[],
  baseRaw: string,
  vatRaw: string,
): VatLineDraft[] {
  if (current.length === 0) {
    const existingBase = parseOptionalNumber(baseRaw);
    const existingVat = parseOptionalNumber(vatRaw);
    if (existingBase !== null && existingBase > 0) {
      const inferredRate = inferSpanishVatRate(existingBase, existingVat);
      const nextRate = SPANISH_VAT_RATES.find((r) => r !== inferredRate) ?? 10;
      return [
        {
          rate: inferredRate,
          baseEur: String(existingBase),
          vatEur: String(existingVat ?? computeVatLineAmount(existingBase, inferredRate)),
        },
        { rate: nextRate, baseEur: "0", vatEur: "0" },
      ];
    }
    return [
      { rate: 21, baseEur: "0", vatEur: "0" },
      { rate: 10, baseEur: "0", vatEur: "0" },
    ];
  }

  const used = new Set(current.map((l) => l.rate));
  const nextRate = SPANISH_VAT_RATES.find((r) => !used.has(r)) ?? 0;
  return [...current, { rate: nextRate, baseEur: "0", vatEur: "0" }];
}

export function updateVatLineDraftRate(
  lines: VatLineDraft[],
  index: number,
  rate: number,
): VatLineDraft[] {
  return lines.map((line, i) => {
    if (i !== index) return line;
    const base = parseOptionalNumber(line.baseEur) ?? 0;
    return { ...line, rate, vatEur: String(computeVatLineAmount(base, rate)) };
  });
}

export function updateVatLineDraftBase(
  lines: VatLineDraft[],
  index: number,
  baseEur: string,
): VatLineDraft[] {
  return lines.map((line, i) => {
    if (i !== index) return line;
    const base = parseOptionalNumber(baseEur) ?? 0;
    return { ...line, baseEur, vatEur: String(computeVatLineAmount(base, line.rate)) };
  });
}

export function updateVatLineDraftVat(
  lines: VatLineDraft[],
  index: number,
  vatEur: string,
): VatLineDraft[] {
  return lines.map((line, i) => (i === index ? { ...line, vatEur } : line));
}

export function parseVatLineDrafts(lines: VatLineDraft[]): SupplierInvoiceVatLine[] {
  return lines
    .map((l) => ({
      rate: l.rate,
      baseEur: parseOptionalNumber(l.baseEur) ?? 0,
      vatEur: parseOptionalNumber(l.vatEur) ?? 0,
    }))
    .filter((l) => l.baseEur > 0 || l.vatEur > 0);
}

export function buildUpdateInvoiceInput(params: {
  invoice: SupplierInvoice;
  form: InvoiceFormSnapshot;
  statusOverride?: SupplierInvoice["status"];
}) {
  const { invoice, form, statusOverride } = params;
  return {
    id: invoice.id,
    status: statusOverride ?? invoice.status,
    supplierName: form.supplier.trim() || null,
    supplierNif: form.nif.trim().toUpperCase() || null,
    invoiceNumber: form.invoiceNumber.trim() || null,
    invoiceDateMs: fromDateInputValue(form.date),
    vatProfile: form.profile,
    baseEur: parseOptionalNumber(form.base),
    vatEur: parseOptionalNumber(form.vat),
    irpfEur: parseOptionalNumber(form.irpf),
    totalEur: parseOptionalNumber(form.total),
    vatLines: parseVatLineDrafts(form.vatLines),
  };
}

export function findNextInvoiceCandidate(
  visibleItems: SupplierInvoice[],
  currentId: string,
): SupplierInvoice | null {
  const currentIdx = visibleItems.findIndex((item) => item.id === currentId);
  const nextAfterCurrent = currentIdx >= 0 ? visibleItems[currentIdx + 1] : undefined;
  return nextAfterCurrent ?? visibleItems.find((item) => item.id !== currentId) ?? null;
}
