import {
  normalizeSupplierEmail,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminSupplier,
  type AdminSupplierListItem,
  type SupplierInvoice,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { findMatchingSupplierForKey } from "../suppliers/supplierCrud.js";
import { resolveCanonicalSupplierKey } from "../suppliers/supplierStorage.js";
import { buildSupplierInvoiceExportFilename, formatDateEs } from "./exportFormatting.js";

const RECEIVED_INVOICE_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Fecha Factura", key: "date", width: 14 },
  { header: "Nº Factura", key: "number", width: 20 },
  { header: "Proveedor", key: "supplier", width: 28 },
  { header: "NIF/CIF", key: "nif", width: 15 },
  { header: "Email proveedor", key: "supplierEmail", width: 28 },
  { header: "Teléfono", key: "supplierPhone", width: 17 },
  { header: "WhatsApp", key: "supplierWhatsapp", width: 17 },
  { header: "Web", key: "supplierWebsite", width: 26 },
  { header: "Base imponible", key: "base", width: 15 },
  { header: "Tipo IVA %", key: "vatRate", width: 12 },
  { header: "Cuota IVA", key: "vat", width: 14 },
  { header: "IRPF", key: "irpf", width: 12 },
  { header: "Total", key: "total", width: 14 },
  { header: "Perfil IVA", key: "vatProfile", width: 20 },
  { header: "Desglose IVA", key: "vatLines", width: 38 },
  { header: "Extracción IA", key: "extractionStatus", width: 16 },
  { header: "Estado", key: "status", width: 15 },
  { header: "Vinculada BBVA", key: "linked", width: 15 },
  { header: "Fecha pago BBVA", key: "bbvaDate", width: 16 },
  { header: "Importe pago BBVA", key: "bbvaAmount", width: 17 },
  { header: "Casilla", key: "mailbox", width: 12 },
  { header: "Notas", key: "notes", width: 28 },
  { header: "Archivo PDF", key: "file", width: 34 },
];

const SUPPLIERS_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Proveedor", key: "name", width: 30 },
  { header: "NIF/CIF", key: "nif", width: 15 },
  { header: "Email facturación", key: "billingEmail", width: 30 },
  { header: "Teléfono", key: "phone", width: 17 },
  { header: "WhatsApp", key: "whatsapp", width: 17 },
  { header: "Sitio web", key: "website", width: 28 },
  { header: "Canal preferido", key: "preferredChannel", width: 15 },
  { header: "Facturas periodo", key: "invoicesCount", width: 16 },
  { header: "Base total", key: "baseTotal", width: 14 },
  { header: "IVA total", key: "vatTotal", width: 14 },
  { header: "IRPF total", key: "irpfTotal", width: 13 },
  { header: "Total facturado", key: "totalEur", width: 16 },
  { header: "Pagos BBVA pend.", key: "pendingBbvaCount", width: 16 },
  { header: "Importe pendiente", key: "pendingMissingEur", width: 17 },
  { header: "Origen contacto", key: "contactSource", width: 15 },
  { header: "Notas", key: "notes", width: 30 },
];

function formatOptionalAmount(value: number | null | undefined): number | "" {
  return typeof value === "number" ? value : "";
}

function formatVatLinesSummary(vatLines: SupplierInvoice["vatLines"]): string {
  if (vatLines.length === 0) return "";
  return vatLines
    .map((line) => `${line.rate}%: ${line.baseEur.toFixed(2)} € (IVA ${line.vatEur.toFixed(2)} €)`)
    .join(" | ");
}

function createSheetWithHeader(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: Partial<ExcelJS.Column>[],
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true };
  return sheet;
}

function resolveMatchedSupplierForInvoice(
  inv: SupplierInvoice,
  suppliers: readonly AdminSupplierListItem[],
): AdminSupplier | null {
  const name = inv.supplierName ?? inv.fromName;
  const supplierKey = resolveCanonicalSupplierKey({ name, nif: inv.supplierNif });
  return findMatchingSupplierForKey(suppliers, {
    supplierKey,
    supplierName: name,
    supplierNif: inv.supplierNif,
  });
}

function resolveLinkedBbvaSummary(
  inv: SupplierInvoice,
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>,
): { linkedLabel: string; bbvaDate: string; bbvaAmount: number | "" } {
  const ids = inv.linkedBbvaIds.length > 0 ? inv.linkedBbvaIds : inv.linkedBbvaId ? [inv.linkedBbvaId] : [];
  if (ids.length === 0) return { linkedLabel: "No", bbvaDate: "", bbvaAmount: "" };
  const linked = ids
    .map((id) => bbvaById.get(id))
    .filter((entry): entry is AdminBbvaEntry => Boolean(entry));
  const dates = linked.map((e) => formatDateEs(e.date)).filter(Boolean);
  const totalAmount =
    linked.length > 0 ? roundCurrency(linked.reduce((sum, e) => sum + Math.abs(e.amount), 0)) : "";
  return {
    linkedLabel: ids.length > 1 ? `Sí (${ids.length})` : "Sí",
    bbvaDate: dates.join(", "),
    bbvaAmount: totalAmount,
  };
}

function firstNonEmpty(...values: Array<string | null | undefined>): string {
  for (const val of values) {
    if (val && val.trim()) return val.trim();
  }
  return "";
}

function resolveInvoiceContactColumns(inv: SupplierInvoice, matched: AdminSupplier | null) {
  return {
    nif: firstNonEmpty(inv.supplierNif, matched?.nif),
    supplierEmail: firstNonEmpty(
      matched?.billingEmail,
      normalizeSupplierEmail(inv.supplierEmail),
      normalizeSupplierEmail(inv.fromEmail),
    ),
    supplierPhone: firstNonEmpty(matched?.phone, inv.supplierPhone),
    supplierWhatsapp: firstNonEmpty(matched?.whatsapp, inv.supplierWhatsapp),
    supplierWebsite: firstNonEmpty(matched?.website, inv.supplierWebsite),
  };
}

function buildReceivedInvoiceRow(params: {
  inv: SupplierInvoice;
  suppliers: readonly AdminSupplierListItem[];
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
}) {
  const { inv, suppliers, bbvaById } = params;
  const matched = resolveMatchedSupplierForInvoice(inv, suppliers);
  const bbvaSummary = resolveLinkedBbvaSummary(inv, bbvaById);

  return {
    date: formatDateEs(inv.invoiceDateMs ?? inv.emailDateMs),
    number: inv.invoiceNumber ?? "",
    supplier: inv.supplierName ?? inv.fromName,
    ...resolveInvoiceContactColumns(inv, matched),
    base: formatOptionalAmount(inv.baseEur),
    vatRate: formatOptionalAmount(inv.vatRate),
    vat: formatOptionalAmount(inv.vatEur),
    irpf: formatOptionalAmount(inv.irpfEur),
    total: formatOptionalAmount(inv.totalEur),
    vatProfile: inv.vatProfile,
    vatLines: formatVatLinesSummary(inv.vatLines),
    extractionStatus: inv.extractionStatus,
    status: inv.status,
    linked: bbvaSummary.linkedLabel,
    bbvaDate: bbvaSummary.bbvaDate,
    bbvaAmount: bbvaSummary.bbvaAmount,
    mailbox: inv.mailbox,
    notes: inv.notes ?? "",
    file: inv.fileId ? buildSupplierInvoiceExportFilename(inv) : "Sin adjunto",
  };
}

export function appendReceivedInvoicesSheet(params: {
  workbook: ExcelJS.Workbook;
  supplierInvoices: readonly SupplierInvoice[];
  suppliers: readonly AdminSupplierListItem[];
  bbvaItems: readonly AdminBbvaEntry[];
}): void {
  const sheet = createSheetWithHeader(
    params.workbook,
    "Facturas Recibidas",
    RECEIVED_INVOICE_COLUMNS,
  );
  const bbvaById = new Map(params.bbvaItems.map((e) => [e.id, e]));
  const activeInvoices = params.supplierInvoices.filter((inv) => inv.status !== "discarded");

  let totalBase = 0;
  let totalVat = 0;
  let totalIrpf = 0;
  let totalGross = 0;

  for (const inv of activeInvoices) {
    sheet.addRow(buildReceivedInvoiceRow({ inv, suppliers: params.suppliers, bbvaById }));
    totalBase += inv.baseEur ?? 0;
    totalVat += inv.vatEur ?? 0;
    totalIrpf += inv.irpfEur ?? 0;
    totalGross += inv.totalEur ?? 0;
  }

  const totalRow = sheet.addRow({
    supplier: `TOTAL (${activeInvoices.length} facturas recibidas)`,
    base: roundCurrency(totalBase),
    vat: roundCurrency(totalVat),
    irpf: roundCurrency(totalIrpf),
    total: roundCurrency(totalGross),
  });
  totalRow.font = { bold: true };
}

interface SupplierPeriodTotals {
  count: number;
  baseEur: number;
  vatEur: number;
  irpfEur: number;
  totalEur: number;
}

function accumulateInvoiceTotalsBySupplierKey(
  invoices: readonly SupplierInvoice[],
  suppliers: readonly AdminSupplierListItem[],
): Map<string, SupplierPeriodTotals> {
  const map = new Map<string, SupplierPeriodTotals>();
  for (const inv of invoices) {
    if (inv.status === "discarded") continue;
    const matched = resolveMatchedSupplierForInvoice(inv, suppliers);
    const key =
      matched?.supplierKey ??
      resolveCanonicalSupplierKey({ name: inv.supplierName ?? inv.fromName, nif: inv.supplierNif });
    const prev = map.get(key) ?? { count: 0, baseEur: 0, vatEur: 0, irpfEur: 0, totalEur: 0 };
    prev.count += 1;
    prev.baseEur = roundCurrency(prev.baseEur + (inv.baseEur ?? 0));
    prev.vatEur = roundCurrency(prev.vatEur + (inv.vatEur ?? 0));
    prev.irpfEur = roundCurrency(prev.irpfEur + (inv.irpfEur ?? 0));
    prev.totalEur = roundCurrency(prev.totalEur + (inv.totalEur ?? 0));
    map.set(key, prev);
  }
  return map;
}

const ZERO_SUPPLIER_TOTALS: SupplierPeriodTotals = {
  count: 0,
  baseEur: 0,
  vatEur: 0,
  irpfEur: 0,
  totalEur: 0,
};

function buildSupplierSheetRow(sup: AdminSupplierListItem, totals: SupplierPeriodTotals) {
  return {
    name: sup.name,
    nif: sup.nif ?? "",
    billingEmail: sup.billingEmail ?? "",
    phone: sup.phone ?? "",
    whatsapp: sup.whatsapp ?? "",
    website: sup.website ?? "",
    preferredChannel: sup.preferredChannel,
    invoicesCount: totals.count,
    baseTotal: totals.baseEur,
    vatTotal: totals.vatEur,
    irpfTotal: totals.irpfEur,
    totalEur: totals.totalEur,
    pendingBbvaCount: sup.pendingBbvaCount,
    pendingMissingEur: sup.pendingMissingEur,
    contactSource: sup.contactSource,
    notes: sup.notes ?? "",
  };
}

export function appendSuppliersSheet(params: {
  workbook: ExcelJS.Workbook;
  suppliers: readonly AdminSupplierListItem[];
  supplierInvoices: readonly SupplierInvoice[];
}): void {
  const sheet = createSheetWithHeader(params.workbook, "Proveedores", SUPPLIERS_COLUMNS);
  const totalsByKey = accumulateInvoiceTotalsBySupplierKey(
    params.supplierInvoices,
    params.suppliers,
  );

  let sumBase = 0;
  let sumVat = 0;
  let sumIrpf = 0;
  let sumTotal = 0;
  let sumPending = 0;

  for (const sup of params.suppliers) {
    const totals = totalsByKey.get(sup.supplierKey) ?? ZERO_SUPPLIER_TOTALS;
    sheet.addRow(buildSupplierSheetRow(sup, totals));
    sumBase += totals.baseEur;
    sumVat += totals.vatEur;
    sumIrpf += totals.irpfEur;
    sumTotal += totals.totalEur;
    sumPending += sup.pendingMissingEur;
  }

  const totalRow = sheet.addRow({
    name: `TOTAL (${params.suppliers.length} proveedores)`,
    baseTotal: roundCurrency(sumBase),
    vatTotal: roundCurrency(sumVat),
    irpfTotal: roundCurrency(sumIrpf),
    totalEur: roundCurrency(sumTotal),
    pendingMissingEur: roundCurrency(sumPending),
  });
  totalRow.font = { bold: true };
}
