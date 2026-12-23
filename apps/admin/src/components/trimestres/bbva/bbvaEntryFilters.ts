import {
  BBVA_DEFAULT_EXPENSE_TYPES,
  BBVA_EXPENSE_CATEGORIES,
  type AdminBbvaEntry,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
} from "@in-and-out/domain";
import { BBVA_TYPE_META, EXPENSE_CATEGORY_META, VAT_PROFILE_META } from "../quarterUtils";

export type BbvaPanelViewMode = "iva" | "gastos";
export type VatStatusFilter = "all" | "no_invoice" | "estimated" | "verified" | "zero";
export type ExpenseCategoryFilter = "all" | "unclassified" | BbvaExpenseCategory;

export interface BbvaTaxDraft {
  type: BbvaEntryType;
  vatProfile: BbvaVatProfile;
  expenseCategory: BbvaExpenseCategory;
  supplierName: string;
  customBase: string;
  customVat: string;
  supplierNote: string;
}

export const VAT_FILTER_OPTIONS = [
  { id: "all", label: "Todos" },
  { id: "no_invoice", label: "Sin factura / Parcial" },
  { id: "estimated", label: "Por revisar (Estimados)" },
  { id: "verified", label: "Verificados / Regla" },
  { id: "zero", label: "Sin IVA (0% / ISP)" },
] as const;

export const EXEMPT_VAT_ENTRY_TYPES: ReadonlySet<BbvaEntryType> = new Set<BbvaEntryType>([
  "salary-payment",
  "social-security-payment",
  "tax-payment",
]);

export function suggestSupplierPattern(description: string): string {
  const cleaned = description
    .replace(/^(PA CON TARJETA|ADEUDO POR DOMICILIAC\w*|TRANSFERENCIAS?)\s*/i, "")
    .replace(/\d{4,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 32) || description.slice(0, 32).trim();
}

export function createEmptyTaxDraft(): BbvaTaxDraft {
  return {
    type: "generic-payment",
    vatProfile: "standard_21",
    expenseCategory: "otros",
    supplierName: "",
    customBase: "",
    customVat: "",
    supplierNote: "",
  };
}

export function createTaxDraftFromEntry(entry: AdminBbvaEntry): BbvaTaxDraft {
  return {
    type: entry.type,
    vatProfile: entry.vatProfile,
    expenseCategory: entry.expenseCategory,
    supplierName: entry.supplierName,
    customBase: entry.customBaseEur !== null ? String(entry.customBaseEur) : "",
    customVat: entry.customVatEur !== null ? String(entry.customVatEur) : "",
    supplierNote: entry.supplierNote ?? "",
  };
}

function parseRawDecimal(raw: string): number | null {
  return raw.trim() ? Number.parseFloat(raw.replace(",", ".")) : null;
}

function toFiniteOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

export function buildUpdateBbvaTaxPayload(entry: AdminBbvaEntry, draft: BbvaTaxDraft) {
  const parsedBase = parseRawDecimal(draft.customBase);
  const parsedVat = parseRawDecimal(draft.customVat);
  const trimmedSupplier = draft.supplierName.trim();

  return {
    id: entry.id,
    ...(draft.type !== entry.type ? { type: draft.type } : {}),
    ...(draft.vatProfile !== entry.vatProfile || parsedVat !== null
      ? { vatProfile: draft.vatProfile }
      : {}),
    ...(draft.expenseCategory !== entry.expenseCategory
      ? { expenseCategory: draft.expenseCategory }
      : {}),
    ...(trimmedSupplier !== entry.supplierName ? { supplierName: trimmedSupplier || null } : {}),
    customBaseEur: toFiniteOrNull(parsedBase),
    customVatEur: toFiniteOrNull(parsedVat),
    supplierNote: draft.supplierNote.trim() || null,
    reconciled: true,
  };
}

export function collectAvailableTypes(entries: readonly AdminBbvaEntry[]): BbvaEntryType[] {
  const seen = new Set<BbvaEntryType>();
  for (const item of entries) {
    seen.add(item.type);
  }
  return Array.from(seen);
}

export function resolveEffectiveSelectedTypes(
  available: readonly BbvaEntryType[],
  selected: readonly BbvaEntryType[] | null,
): BbvaEntryType[] {
  if (selected !== null) {
    return selected.filter((type) => available.includes(type));
  }
  const defaults = BBVA_DEFAULT_EXPENSE_TYPES.filter((type) => available.includes(type));
  return defaults.length > 0 ? defaults : [...available];
}

export function collectAvailableCategories(
  entries: readonly AdminBbvaEntry[],
): BbvaExpenseCategory[] {
  const seen = new Set<BbvaExpenseCategory>();
  for (const item of entries) {
    if (item.expenseCategory !== "otros") {
      seen.add(item.expenseCategory);
    }
  }
  return BBVA_EXPENSE_CATEGORIES.filter((cat) => seen.has(cat));
}

export function matchesVatFilter(entry: AdminBbvaEntry, filter: VatStatusFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "no_invoice":
      return entry.invoiceMatchStatus === "unmatched" || entry.invoiceMatchStatus === "partial";
    case "estimated":
      return entry.vatSource === "default" && !entry.reconciled;
    case "verified":
      return entry.vatSource !== "default" || entry.reconciled;
    case "zero":
      return (
        entry.vatProfile === "exempt_0" ||
        entry.vatProfile === "intra_eu_isp" ||
        entry.vatProfile === "non_deductible"
      );
  }
}

export function matchesCategoryFilter(
  entry: AdminBbvaEntry,
  filter: ExpenseCategoryFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "unclassified") {
    return entry.expenseCategory === "otros" && entry.expenseCategorySource === "default";
  }
  return entry.expenseCategory === filter;
}

export function matchesSearchQuery(entry: AdminBbvaEntry, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const searchableFields = [
    entry.description,
    entry.supplierName,
    entry.amount.toString(),
    BBVA_TYPE_META[entry.type].label,
    VAT_PROFILE_META[entry.vatProfile].label,
    EXPENSE_CATEGORY_META[entry.expenseCategory].label,
    entry.supplierNote ?? "",
  ];
  return searchableFields.some((field) => field.toLowerCase().includes(normalizedQuery));
}

export interface FilterBbvaEntriesParams {
  entries: readonly AdminBbvaEntry[];
  viewMode: BbvaPanelViewMode;
  vatFilter: VatStatusFilter;
  categoryFilter: ExpenseCategoryFilter;
  searchText: string;
}

export function filterBbvaEntries(params: FilterBbvaEntriesParams): AdminBbvaEntry[] {
  const normalizedQuery = params.searchText.trim().toLowerCase();
  const isIvaView = params.viewMode === "iva";

  return params.entries.filter((entry) => {
    const matchesModeFilter = isIvaView
      ? matchesVatFilter(entry, params.vatFilter)
      : matchesCategoryFilter(entry, params.categoryFilter);
    return matchesModeFilter && matchesSearchQuery(entry, normalizedQuery);
  });
}
