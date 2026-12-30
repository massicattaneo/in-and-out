import {
  roundCurrency,
  type AdminBbvaEntry,
  type AdminQuarterPreviewResponse,
  type AdminSupplierListItem,
  type SupplierInvoice,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import type { QuarterBillPdfGroup } from "../adminFinance/quarterBills.js";
import { splitVatInclusive } from "../vatCalculator/vatRatesAndRules.js";
import { formatDateEs } from "./exportFormatting.js";
import {
  appendReceivedInvoicesSheet,
  appendSuppliersSheet,
} from "./receivedAndSuppliersSheets.js";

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
  { header: "Estado factura", key: "invoiceMatchStatus", width: 15 },
  { header: "Conciliado", key: "reconciled", width: 12 },
];

const ISSUED_BILL_DETAIL_COLUMNS: Partial<ExcelJS.Column>[] = [
  { header: "Nº Factura", key: "billNumber", width: 18 },
  { header: "Fecha", key: "date", width: 13 },
  { header: "Centro", key: "center", width: 16 },
  { header: "Cliente", key: "clientName", width: 28 },
  { header: "NIF Cliente", key: "clientNif", width: 15 },
  { header: "Conceptos", key: "concepts", width: 42 },
  { header: "Método pago", key: "paymentType", width: 16 },
  { header: "Base imponible", key: "base", width: 15 },
  { header: "IVA (21%)", key: "vat", width: 14 },
  { header: "Total", key: "total", width: 14 },
];

const ISSUED_CENTER_SUMMARY_COLUMNS: Partial<ExcelJS.Column>[] = [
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

function appendBbvaOutflowsSheet(params: {
  workbook: ExcelJS.Workbook;
  sheetName: string;
  entries: readonly AdminBbvaEntry[];
}): void {
  const sheet = createTitledWorksheet(params.workbook, params.sheetName, BBVA_COLUMNS);
  let sumAmount = 0;
  let sumBase = 0;
  let sumVat = 0;
  let sumIrpf = 0;

  for (const row of params.entries) {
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
      invoiceMatchStatus: row.invoiceMatchStatus,
      reconciled: row.reconciled ? "Sí" : "No",
    });
    sumAmount += row.amount;
    sumBase += row.vatBaseEur;
    sumVat += row.vatAmountEur;
    sumIrpf += row.irpfAmountEur;
  }

  const totalRow = sheet.addRow({
    supplier: `TOTAL (${params.entries.length} movimientos)`,
    amount: roundCurrency(sumAmount),
    base: roundCurrency(sumBase),
    vat: roundCurrency(sumVat),
    irpf: roundCurrency(sumIrpf),
  });
  totalRow.font = { bold: true };
}

function appendBbvaExpensesSheets(
  workbook: ExcelJS.Workbook,
  bbvaItems: readonly AdminBbvaEntry[],
): void {
  const outflows = bbvaItems.filter((row) => row.amount < 0);
  const requiringInvoice = outflows.filter((row) => row.invoiceMatchStatus !== "not_required");
  const notRequiringInvoice = outflows.filter((row) => row.invoiceMatchStatus === "not_required");

  appendBbvaOutflowsSheet({
    workbook,
    sheetName: "Gastos Req. Factura",
    entries: requiringInvoice,
  });
  appendBbvaOutflowsSheet({
    workbook,
    sheetName: "Gastos Sin Factura",
    entries: notRequiringInvoice,
  });
}

function appendIssuedCentersFallbackSheet(
  workbook: ExcelJS.Workbook,
  preview: AdminQuarterPreviewResponse,
): void {
  const sheet = createTitledWorksheet(workbook, "Facturas Emitidas", ISSUED_CENTER_SUMMARY_COLUMNS);
  for (const center of preview.centersBreakdown) {
    sheet.addRow({
      center: center.label,
      card: center.cardEur,
      cash: center.cashEur,
      total: roundCurrency(center.cardEur + center.cashEur),
      clients: center.newClientsCount,
    });
  }
  const totalRow = sheet.addRow({
    center: `TOTAL (${preview.allBillsCount} facturas emitidas)`,
    card: preview.totals.cardEur,
    cash: preview.totals.cashEur,
    total: preview.totals.inputsEur,
    clients: preview.totals.newClientsCount,
  });
  totalRow.font = { bold: true };
}

function appendIssuedInvoicesSheet(params: {
  workbook: ExcelJS.Workbook;
  preview: AdminQuarterPreviewResponse;
  issuedBills?: readonly QuarterBillPdfGroup[];
}): void {
  const bills = params.issuedBills ?? [];
  if (bills.length === 0) {
    appendIssuedCentersFallbackSheet(params.workbook, params.preview);
    return;
  }

  const sheet = createTitledWorksheet(
    params.workbook,
    "Facturas Emitidas",
    ISSUED_BILL_DETAIL_COLUMNS,
  );
  let totalBase = 0;
  let totalVat = 0;
  let totalGross = 0;

  for (const bill of bills) {
    const gross = roundCurrency(bill.items.reduce((sum, item) => sum + item.amountEur, 0));
    const { baseEur, vatEur } = splitVatInclusive(gross, 0.21);
    sheet.addRow({
      billNumber: bill.billNumber,
      date: bill.dateStr,
      center: bill.centerId,
      clientName: bill.billInfo.name,
      clientNif: bill.billInfo.nif,
      concepts: bill.items.map((i) => i.description).join(" · "),
      paymentType: Array.from(new Set(bill.items.map((i) => i.paymentType))).join(", "),
      base: baseEur,
      vat: vatEur,
      total: gross,
    });
    totalBase += baseEur;
    totalVat += vatEur;
    totalGross += gross;
  }

  const totalRow = sheet.addRow({
    billNumber: `TOTAL (${bills.length})`,
    base: roundCurrency(totalBase),
    vat: roundCurrency(totalVat),
    total: roundCurrency(totalGross),
  });
  totalRow.font = { bold: true };
}

export async function buildGestoriaSummaryWorkbookBuffer(args: {
  periodLabel: string;
  preview: AdminQuarterPreviewResponse;
  bbvaItems: readonly AdminBbvaEntry[];
  supplierInvoices: readonly SupplierInvoice[];
  suppliers?: readonly AdminSupplierListItem[];
  issuedBills?: readonly QuarterBillPdfGroup[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "In&Out Belleza Admin";
  workbook.created = new Date();
  const suppliers = args.suppliers ?? [];

  appendModelo303SummarySheet(workbook, args.periodLabel, args.preview);
  appendReceivedInvoicesSheet({
    workbook,
    supplierInvoices: args.supplierInvoices,
    suppliers,
    bbvaItems: args.bbvaItems,
  });
  appendSuppliersSheet({
    workbook,
    suppliers,
    supplierInvoices: args.supplierInvoices,
  });
  appendIssuedInvoicesSheet({
    workbook,
    preview: args.preview,
    issuedBills: args.issuedBills,
  });
  appendBbvaExpensesSheets(workbook, args.bbvaItems);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
