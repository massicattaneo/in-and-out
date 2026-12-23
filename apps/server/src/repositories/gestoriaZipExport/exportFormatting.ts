import type { SupplierInvoice } from "@in-and-out/domain";

export function sanitizeSlug(raw: string, fallback: string): string {
  const clean = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48);
  return clean || fallback;
}

export function formatDateYmd(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDateEs(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${d.getUTCFullYear()}`;
}

export function buildSupplierInvoiceExportFilename(
  invoice: Pick<
    SupplierInvoice,
    "invoiceDateMs" | "emailDateMs" | "supplierName" | "fromName" | "invoiceNumber" | "id"
  >,
): string {
  const datePart = formatDateYmd(invoice.invoiceDateMs ?? invoice.emailDateMs);
  const supplierPart = sanitizeSlug(
    invoice.supplierName || invoice.fromName || "Proveedor",
    "Proveedor",
  );
  const numberPart = sanitizeSlug(invoice.invoiceNumber || invoice.id.slice(-6), "SN");
  return `${datePart}_${supplierPart}_${numberPart}.pdf`;
}
