import type {
  AdminBbvaEntry,
  BbvaInvoiceMatchStatus,
  ReconciliationSuggestion,
  SupplierInvoice,
} from "@in-and-out/domain";

export type BbvaMatchFilter = "unmatched" | "partial" | "matched" | "not_required" | "all";
export type InvoiceLinkFilter = "unlinked" | "linked" | "all";

export interface BatchOcrNoticeParams {
  cancelled: boolean;
  totalToExtract: number;
  ocrOk: number;
  ocrFailed: number;
  linkedGroups: number;
  linkFailed: number;
}

export const MATCH_STATUS_META: Record<
  BbvaInvoiceMatchStatus,
  { label: string; badgeClass: string }
> = {
  matched: {
    label: "Cuadrada ✓",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  partial: {
    label: "Parcial",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  unmatched: {
    label: "Sin factura",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
  },
  not_required: {
    label: "No requiere",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-500",
  },
};

export const SUGGESTION_KIND_LABELS: Record<ReconciliationSuggestion["kind"], string> = {
  "1_to_1": "1:1 Exacto",
  "1_to_n": "1 BBVA → N Facturas",
  n_to_1: "N BBVA → 1 Factura",
};

export function formatShortDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function roundEuroAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

export function matchesBbvaFilter(
  entry: AdminBbvaEntry,
  filter: BbvaMatchFilter,
  normalizedQuery: string,
): boolean {
  if (filter !== "all" && entry.invoiceMatchStatus !== filter) return false;
  if (!normalizedQuery) return true;
  const searchableFields = [
    entry.description,
    entry.supplierName,
    Math.abs(entry.amount).toFixed(2),
    entry.supplierNote,
  ];
  return searchableFields.some((field) => (field ?? "").toLowerCase().includes(normalizedQuery));
}

function matchesInvoiceLinkFilter(invoice: SupplierInvoice, filter: InvoiceLinkFilter): boolean {
  if (filter === "unlinked") return invoice.linkedBbvaIds.length === 0;
  if (filter === "linked") return invoice.linkedBbvaIds.length > 0;
  return true;
}

export function matchesInvoiceFilter(
  invoice: SupplierInvoice,
  filter: InvoiceLinkFilter,
  normalizedQuery: string,
): boolean {
  if (!matchesInvoiceLinkFilter(invoice, filter)) return false;
  if (!normalizedQuery) return true;
  const formattedTotal = invoice.totalEur === null ? "" : invoice.totalEur.toFixed(2);
  const searchableFields = [
    invoice.supplierName,
    invoice.fromName,
    invoice.invoiceNumber,
    invoice.supplierNif,
    formattedTotal,
  ];
  return searchableFields.some((field) => (field ?? "").toLowerCase().includes(normalizedQuery));
}

export function sumSelectedBbvaEur(
  selectedIds: readonly string[],
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>,
): number {
  let sum = 0;
  for (const id of selectedIds) {
    const entry = bbvaById.get(id);
    if (entry) sum += Math.abs(entry.amount);
  }
  return roundEuroAmount(sum);
}

export function sumSelectedInvoicesEur(
  selectedIds: readonly string[],
  invoicesById: ReadonlyMap<string, SupplierInvoice>,
): number {
  let sum = 0;
  for (const id of selectedIds) {
    const invoice = invoicesById.get(id);
    if (invoice && typeof invoice.totalEur === "number") sum += invoice.totalEur;
  }
  return roundEuroAmount(sum);
}

export function toggleSelectionId(ids: readonly string[], targetId: string): string[] {
  return ids.includes(targetId) ? ids.filter((id) => id !== targetId) : [...ids, targetId];
}

export function formatLinkSuccessNotice(bbvaCount: number, invoiceCount: number): string {
  const bbvaLabel = bbvaCount > 1 ? "pagos" : "pago";
  const invoiceLabel = invoiceCount > 1 ? "facturas" : "factura";
  return `Vinculado correctamente: ${bbvaCount} ${bbvaLabel} BBVA ↔ ${invoiceCount} ${invoiceLabel}.`;
}

function formatOcrSummaryPart(total: number, ocrOk: number, ocrFailed: number): string {
  if (total === 0) return "0 facturas pendientes de OCR";
  const errorSuffix = ocrFailed > 0 ? ` (${ocrFailed} errores)` : "";
  return `${ocrOk}/${total} facturas leídas con OCR${errorSuffix}`;
}

function formatLinkedSummaryPart(linkedGroups: number, linkFailed: number): string {
  if (linkFailed > 0) {
    return `${linkedGroups} cruces vinculados (${linkFailed} errores al vincular)`;
  }
  return `${linkedGroups} cruces vinculados automáticamente`;
}

export function formatBatchOcrNotice(params: BatchOcrNoticeParams): string {
  const prefix = params.cancelled ? "Proceso detenido: " : "OCR + Conciliación completada: ";
  const ocrPart = formatOcrSummaryPart(params.totalToExtract, params.ocrOk, params.ocrFailed);
  const linkPart = formatLinkedSummaryPart(params.linkedGroups, params.linkFailed);
  return `${prefix}${ocrPart} · ${linkPart}.`;
}
