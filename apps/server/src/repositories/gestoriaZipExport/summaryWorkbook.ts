import type {
  AdminBbvaEntry,
  AdminQuarterPreviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { buildSupplierInvoiceExportFilename, formatDateEs } from "./exportFormatting.js";

const SUMMARY_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Concepto", key: "label", width: 42 },
  { header: "Importe (EUR)", key: "amount", width: 18 },
  { header: "Notas", key: "notes", width: 44 },
];

const BBVA_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Fecha", key: "date", width: 13 },
  { header: "Tipo", key: "type", width: 20 },
  { header: "Categoría", key: "category", width: 20 },
  { header: "Proveedor", key: "supplier", width: 26 },
  { header: "Descripción BBVA", key: "description", width: 48 },
  { header: "Importe", key: "amount", width: 13 },
  { header: "Perfil IVA", key: "vatProfile", width: 20 },
  { header: "Origen IVA", key: "vatSource", width: 12 },
  { header: "Base IVA", key: "base", width: 13 },
  { header: "Cuota IVA", key: "vat", width: 13 },
  { header: "IRPF", key: "irpf", width: 12 },
  { header: "Conciliado", key: "reconciled", width: 12 },
];

const RECEIVED_INVOICE_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Fecha Factura", key: "date", width: 14 },
  { header: "Nº Factura", key: "number", width: 20 },
  { header: "Proveedor", key: "supplier", width: 28 },
  { header: "NIF/CIF", key: "nif", width: 15 },
  { header: "Base", key: "base", width: 13 },
  { header: "Tipo IVA %", key: "vatRate", width: 12 },
  { header: "Cuota IVA", key: "vat", width: 13 },
  { header: "IRPF", key: "irpf", width: 12 },
  { header: "Total", key: "total", width: 13 },
  { header: "Perfil IVA", key: "vatProfile", width: 20 },
  { header: "Desglose IVA", key: "vatLines", width: 38 },
  { header: "Estado", key: "status", width: 16 },
  { header: "Casilla", key: "mailbox", width: 12 },
  { header: "Vinculada BBVA", key: "linked", width: 14 },
  { header: "Archivo PDF", key: "file", width: 34 },
];

const ISSUED_INVOICE_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Centro", key: "center", width: 24 },
  { header: "Tarjeta (EUR)", key: "card", width: 16 },
  { header: "Efectivo (EUR)", key: "cash", width: 16 },
  { header: "Total (EUR)", key: "total", width: 16 },
  { header: "Nuevos clientes", key: "clients", width: 16 },
];

function createTitledWorksheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: Partial<ExcelJS.Column>[],
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true };
  return sheet;
}

function appendModelo303SummarySheet(
  workbook: ExcelJS.Workbook,
  periodLabel: string,
  preview: AdminQuarterPreviewResponse,
): void {
  const sheet = createTitledWorksheet(workbook, "Resumen Modelo 303", SUMMARY_COLUMNS);
  const vat = preview.vatSummary;
  const resultLabel = vat.isCredit
    ? "RESULTADO MODELO 303 (A COMPENSAR)"
    : "RESULTADO MODELO 303 (A INGRESAR)";

  sheet.addRows([
    { label: `Periodo: ${periodLabel}`, amount: "", notes: "HIDIME BELLEZA S.L. (B93140986)" },
    {
      label: "Ingresos totales (Caja/TPV)",
      amount: vat.repercutido.grossEur,
      notes: "IVA incluido",
    },
    {
      label: "Base imponible IVA Repercutido (21%)",
      amount: vat.repercutido.baseEur,
      notes: "Casilla 07",
    },
    { label: "IVA Repercutido devengado", amount: vat.repercutido.vatEur, notes: "Casilla 09" },
    {
      label: "Base imponible IVA Soportado deducible",
      amount: vat.soportado.totalBaseEur,
      notes: "",
    },
    {
      label: "IVA Soportado total deducible",
      amount: vat.soportado.totalVatEur,
      notes: `Verificado: ${vat.soportado.verifiedVatEur.toFixed(2)} € · Estimado: ${vat.soportado.estimatedVatEur.toFixed(2)} €`,
    },
    {
      label: "Base ISP Intracomunitaria (autoliquidación)",
      amount: vat.intraEuIsp.baseEur,
      notes: `Cuota neutra: ±${vat.intraEuIsp.vatEur.toFixed(2)} € (${vat.intraEuIsp.count} mov.)`,
    },
    {
      label: "Cuotas a compensar periodos anteriores",
      amount: vat.carryOverCreditEur,
      notes: "Casilla 78",
    },
    {
      label: resultLabel,
      amount: vat.netVatPayableEur,
      notes: `Cobertura IVA: ${vat.coverage.coveragePct.toFixed(1)}% (${vat.coverage.invoiceLinkedCount} con factura)`,
    },
    {
      label: "Retenciones IRPF Alquileres (Modelo 115)",
      amount: vat.withholdingsInfo.rentIrpf115Eur,
      notes: "Informativo",
    },
    {
      label: "Retenciones IRPF Profesionales (Modelo 111)",
      amount: vat.withholdingsInfo.professionalIrpf111Eur,
      notes: "Informativo",
    },
  ]);
}

function appendBbvaExpensesSheet(
  workbook: ExcelJS.Workbook,
  bbvaItems: readonly AdminBbvaEntry[],
): void {
  const sheet = createTitledWorksheet(workbook, "Gastos BBVA", BBVA_COLUMNS);
  for (const row of bbvaItems) {
    sheet.addRow({
      date: formatDateEs(row.date),
      type: row.type,
      category: row.expenseCategory,
      supplier: row.supplierName,
      description: row.description,
      amount: row.amount,
      vatProfile: row.vatProfile,
      vatSource: row.vatSource,
      base: row.vatBaseEur,
      vat: row.vatAmountEur,
      irpf: row.irpfAmountEur,
      reconciled: row.reconciled ? "Sí" : "No",
    });
  }
}

function formatOptionalAmount(value: number | null | undefined): number | "" {
  return value ?? "";
}

function formatVatLinesSummary(vatLines: SupplierInvoice["vatLines"]): string {
  if (vatLines.length === 0) return "";
  return vatLines
    .map((line) => `${line.rate}%: ${line.baseEur.toFixed(2)} € (IVA ${line.vatEur.toFixed(2)} €)`)
    .join(" | ");
}

function buildReceivedInvoiceRow(inv: SupplierInvoice) {
  return {
    date: formatDateEs(inv.invoiceDateMs ?? inv.emailDateMs),
    number: inv.invoiceNumber ?? "",
    supplier: inv.supplierName ?? inv.fromName,
    nif: inv.supplierNif ?? "",
    base: formatOptionalAmount(inv.baseEur),
    vatRate: formatOptionalAmount(inv.vatRate),
    vat: formatOptionalAmount(inv.vatEur),
    irpf: formatOptionalAmount(inv.irpfEur),
    total: formatOptionalAmount(inv.totalEur),
    vatProfile: inv.vatProfile,
    vatLines: formatVatLinesSummary(inv.vatLines),
    status: inv.status,
    mailbox: inv.mailbox,
    linked: inv.linkedBbvaId ? "Sí" : "No",
    file: inv.fileId ? buildSupplierInvoiceExportFilename(inv) : "Sin adjunto",
  };
}

function appendReceivedInvoicesSheet(
  workbook: ExcelJS.Workbook,
  supplierInvoices: readonly SupplierInvoice[],
): void {
  const sheet = createTitledWorksheet(workbook, "Facturas Recibidas", RECEIVED_INVOICE_COLUMNS);
  for (const inv of supplierInvoices) {
    if (inv.status === "discarded") continue;
    sheet.addRow(buildReceivedInvoiceRow(inv));
  }
}

function appendIssuedInvoicesSheet(
  workbook: ExcelJS.Workbook,
  preview: AdminQuarterPreviewResponse,
): void {
  const sheet = createTitledWorksheet(workbook, "Facturas Emitidas", ISSUED_INVOICE_COLUMNS);
  for (const center of preview.centersBreakdown) {
    sheet.addRow({
      center: center.label,
      card: center.cardEur,
      cash: center.cashEur,
      total: Math.round((center.cardEur + center.cashEur) * 100) / 100,
      clients: center.newClientsCount,
    });
  }
  sheet.addRow({
    center: `TOTAL (${preview.allBillsCount} facturas emitidas)`,
    card: preview.totals.cardEur,
    cash: preview.totals.cashEur,
    total: preview.totals.inputsEur,
    clients: preview.totals.newClientsCount,
  });
}

export async function buildGestoriaSummaryWorkbookBuffer(args: {
  periodLabel: string;
  preview: AdminQuarterPreviewResponse;
  bbvaItems: readonly AdminBbvaEntry[];
  supplierInvoices: readonly SupplierInvoice[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "In&Out Belleza Admin";
  workbook.created = new Date();

  appendModelo303SummarySheet(workbook, args.periodLabel, args.preview);
  appendBbvaExpensesSheet(workbook, args.bbvaItems);
  appendReceivedInvoicesSheet(workbook, args.supplierInvoices);
  appendIssuedInvoicesSheet(workbook, args.preview);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
