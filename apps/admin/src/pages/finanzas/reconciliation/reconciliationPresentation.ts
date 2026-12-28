import type {
  AdminBbvaEntry,
  BbvaInvoiceMatchStatus,
  ReconciliationSuggestion,
  SupplierInvoice,
} from "@in-and-out/domain";

export type BbvaMatchFilter = "pending" | "reconciled" | "all";
export type InvoiceLinkFilter = "unlinked" | "pending_ai" | "linked" | "all";

export interface InvoiceCandidateMatch {
  invoice: SupplierInvoice;
  score: number;
  matchHint: string | null;
}

export const MATCH_STATUS_META: Record<
  BbvaInvoiceMatchStatus,
  { label: string; badgeClass: string }
> = {
  matched: {
    label: "Cuadrado ✓",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  partial: {
    label: "Parcial",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  unmatched: {
    label: "Pendiente",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
  },
  not_required: {
    label: "No requiere",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-500",
  },
};

export const SUGGESTION_KIND_LABELS: Record<ReconciliationSuggestion["kind"], string> = {
  "1_to_1": "1:1",
  "1_to_n": "1 pago → varias facturas",
  n_to_1: "Varios pagos → 1 factura",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const IGNORED_SUPPLIER_WORDS = new Set([
  "pago",
  "tarjeta",
  "transferencia",
  "recibo",
  "adeudo",
  "compra",
  "factura",
  "s.l.",
  "s.a.",
  "sl",
  "sa",
  "es",
  "com",
  "the",
  "del",
  "los",
  "las",
  "para",
]);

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

export function isBbvaPending(entry: AdminBbvaEntry): boolean {
  return entry.invoiceMatchStatus === "unmatched" || entry.invoiceMatchStatus === "partial";
}

export function matchesBbvaFilter(
  entry: AdminBbvaEntry,
  filter: BbvaMatchFilter,
  normalizedQuery: string,
): boolean {
  if (filter === "pending" && !isBbvaPending(entry)) return false;
  if (filter === "reconciled" && isBbvaPending(entry)) return false;
  if (!normalizedQuery) return true;
  const searchableFields = [
    entry.description,
    entry.supplierName,
    Math.abs(entry.amount).toFixed(2),
    entry.supplierNote,
  ];
  return searchableFields.some((field) => (field ?? "").toLowerCase().includes(normalizedQuery));
}

export function isInvoicePendingAi(invoice: SupplierInvoice): boolean {
  return (
    invoice.status !== "discarded" &&
    Boolean(invoice.fileId) &&
    (invoice.extractionStatus !== "parsed" ||
      invoice.totalEur === null ||
      invoice.baseEur === null)
  );
}

function matchesInvoiceLinkFilter(invoice: SupplierInvoice, filter: InvoiceLinkFilter): boolean {
  if (filter === "unlinked") return invoice.linkedBbvaIds.length === 0;
  if (filter === "pending_ai") return isInvoicePendingAi(invoice);
  if (filter === "linked") return invoice.linkedBbvaIds.length > 0;
  return true;
}

export function matchesInvoiceFilter(
  invoice: SupplierInvoice,
  filter: InvoiceLinkFilter,
  normalizedQuery: string,
): boolean {
  if (invoice.status === "discarded") return false;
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

function tokenizeLabel(raw: string): Set<string> {
  const clean = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ");
  const tokens = new Set<string>();
  for (const part of clean.split(" ")) {
    if (part.length >= 3 && !IGNORED_SUPPLIER_WORDS.has(part)) {
      tokens.add(part);
    }
  }
  return tokens;
}

function hasSupplierTextOverlap(bbva: AdminBbvaEntry, invoice: SupplierInvoice): boolean {
  const bbvaTokens = tokenizeLabel(`${bbva.supplierName} ${bbva.description}`);
  const invTokens = tokenizeLabel(
    `${invoice.supplierName ?? ""} ${invoice.fromName} ${invoice.fromEmail}`,
  );
  for (const token of invTokens) {
    if (bbvaTokens.has(token)) return true;
  }
  return false;
}

function scoreAmountProximity(
  target: number,
  invTotal: number | null,
): { score: number; hint: string | null } {
  if (typeof invTotal !== "number" || invTotal <= 0) return { score: 0, hint: null };
  const diff = Math.abs(target - invTotal);
  if (diff <= 0.05) return { score: 65, hint: "Importe exacto" };
  if (diff <= 1.0) return { score: 40, hint: "Importe muy próximo" };
  return { score: 0, hint: null };
}

export function scoreInvoiceForBbva(
  bbva: AdminBbvaEntry,
  invoice: SupplierInvoice,
): { score: number; matchHint: string | null } {
  if (invoice.linkedBbvaIds.length > 0) return { score: 0, matchHint: null };
  const target = roundEuroAmount(
    Math.max(0, Math.abs(bbva.amount) - bbva.linkedInvoicesTotalEur),
  );
  const amount = scoreAmountProximity(target, invoice.totalEur);
  const supplierMatches = hasSupplierTextOverlap(bbva, invoice);
  const invDate = invoice.invoiceDateMs ?? invoice.emailDateMs;
  const diffDays = Math.abs(bbva.date - invDate) / DAY_MS;

  let score = amount.score + (supplierMatches ? 30 : 0);
  if (diffDays <= 14 && score > 0) score += 12;

  let matchHint = amount.hint;
  if (supplierMatches) {
    matchHint = matchHint ? `${matchHint} · Proveedor` : "Mismo proveedor";
  }
  return { score, matchHint: score >= 30 ? matchHint : null };
}

export function rankInvoicesForFocus(
  invoices: readonly SupplierInvoice[],
  focusedBbva: AdminBbvaEntry | null,
): InvoiceCandidateMatch[] {
  if (!focusedBbva) {
    return invoices.map((invoice) => ({ invoice, score: 0, matchHint: null }));
  }
  return invoices
    .map((invoice) => ({ invoice, ...scoreInvoiceForBbva(focusedBbva, invoice) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aDiff = Math.abs(
        focusedBbva.date - (a.invoice.invoiceDateMs ?? a.invoice.emailDateMs),
      );
      const bDiff = Math.abs(
        focusedBbva.date - (b.invoice.invoiceDateMs ?? b.invoice.emailDateMs),
      );
      return aDiff - bDiff;
    });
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
  return `Vinculado: ${bbvaCount} ${bbvaLabel} BBVA ↔ ${invoiceCount} ${invoiceLabel}.`;
}
