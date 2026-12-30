import type {
  AdminSupplierListItem,
  InvoiceRequestChannel,
  MissingInvoiceSupplierGroup,
  SupplierContactSource,
} from "@in-and-out/domain";

export type SupplierListFilter = "period" | "pending" | "missing_contact" | "all";
export type RequestGroupFilter = "all" | "ready" | "missing_contact" | "requested";

export const CONTACT_SOURCE_META: Record<
  SupplierContactSource,
  { label: string; badgeClass: string }
> = {
  manual: {
    label: "Manual",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-700",
  },
  invoice_ai: {
    label: "Factura IA",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  email_header: {
    label: "Email",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
};

export const REQUEST_CHANNEL_LABELS: Record<InvoiceRequestChannel, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  copied: "Copiado",
};

export function formatRelativeRequestAge(sentAtMs: number | null | undefined): string {
  if (!sentAtMs) return "";
  const diffDays = Math.max(0, Math.floor((Date.now() - sentAtMs) / (24 * 60 * 60 * 1000)));
  if (diffDays === 0) return "hoy";
  if (diffDays === 1) return "ayer";
  return `hace ${diffDays} días`;
}

export function formatRequestBadgeLabel(params: {
  requestCount?: number;
  lastRequestedAt?: number | null;
}): string | null {
  const count = params.requestCount ?? 0;
  if (count <= 0) return null;
  const age = formatRelativeRequestAge(params.lastRequestedAt);
  const ordinal = count > 1 ? ` · ${count}º aviso` : "";
  return age ? `Solicitada ${age}${ordinal}` : `Solicitada${ordinal}`;
}

export function supplierHasAnyContact(
  s: Pick<AdminSupplierListItem, "billingEmail" | "phone" | "whatsapp">,
): boolean {
  return Boolean(s.billingEmail || s.phone || s.whatsapp);
}

export function supplierActiveInPeriod(
  s: Pick<AdminSupplierListItem, "periodBbvaCount" | "pendingBbvaCount" | "totalInvoicesCount">,
): boolean {
  return s.periodBbvaCount > 0 || s.pendingBbvaCount > 0 || s.totalInvoicesCount > 0;
}

export function matchesSupplierFilter(
  supplier: AdminSupplierListItem,
  filter: SupplierListFilter,
  query: string,
): boolean {
  if (filter === "period" && !supplierActiveInPeriod(supplier)) return false;
  if (filter === "pending" && supplier.pendingBbvaCount === 0) return false;
  if (
    filter === "missing_contact" &&
    (!supplierActiveInPeriod(supplier) || supplierHasAnyContact(supplier))
  ) {
    return false;
  }

  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    supplier.name,
    supplier.nif,
    supplier.billingEmail,
    supplier.phone,
    supplier.whatsapp,
    supplier.website,
    ...supplier.aliases,
  ];
  return haystack.some((v) => (v ?? "").toLowerCase().includes(q));
}

export function matchesRequestGroupFilter(
  group: MissingInvoiceSupplierGroup,
  filter: RequestGroupFilter,
  query: string,
): boolean {
  if (filter === "ready" && (!group.billingEmail || group.requestCount > 0)) return false;
  if (filter === "missing_contact" && Boolean(group.billingEmail)) return false;
  if (filter === "requested" && group.requestCount === 0) return false;

  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [group.supplierName, group.supplierNif, group.billingEmail].some((v) =>
    (v ?? "").toLowerCase().includes(q),
  );
}
