import type {
  AdminBbvaEntry,
  AdminGestoriaExportInput,
  AdminQuarterPreviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import type { Db } from "mongodb";
import { createQuarterBillsPdfBuffer } from "../pdf/createQuarterBillsPdf.js";
import {
  getAdminQuarterPreview,
  listAdminBbvaEntries,
  loadQuarterBillsForPdf,
} from "./adminFinance.js";
import { listSupplierInvoices, readPdfFromGridFs } from "./emailInvoiceSync.js";

function sanitizeSlug(raw: string, fallback: string): string {
  const clean = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48);
  return clean || fallback;
}

function formatDateYmd(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateEs(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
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

export async function buildGestoriaSummaryWorkbookBuffer(args: {
  periodLabel: string;
  preview: AdminQuarterPreviewResponse;
  bbvaItems: readonly AdminBbvaEntry[];
  supplierInvoices: readonly SupplierInvoice[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "In&Out Belleza Admin";
  workbook.created = new Date();

  // Sheet 1: Resumen Modelo 303
  const summarySheet = workbook.addWorksheet("Resumen Modelo 303");
  summarySheet.columns = [
    { header: "Concepto", key: "label", width: 42 },
    { header: "Importe (EUR)", key: "amount", width: 18 },
    { header: "Notas", key: "notes", width: 44 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  const vat = args.preview.vatSummary;
  summarySheet.addRows([
    { label: `Periodo: ${args.periodLabel}`, amount: "", notes: "HIDIME BELLEZA S.L. (B93140986)" },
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
      label: vat.isCredit
        ? "RESULTADO MODELO 303 (A COMPENSAR)"
        : "RESULTADO MODELO 303 (A INGRESAR)",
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

  // Sheet 2: Gastos BBVA
  const bbvaSheet = workbook.addWorksheet("Gastos BBVA");
  bbvaSheet.columns = [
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
  bbvaSheet.getRow(1).font = { bold: true };
  for (const row of args.bbvaItems) {
    bbvaSheet.addRow({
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

  // Sheet 3: Facturas Recibidas
  const invSheet = workbook.addWorksheet("Facturas Recibidas");
  invSheet.columns = [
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
  invSheet.getRow(1).font = { bold: true };
  for (const inv of args.supplierInvoices) {
    if (inv.status === "discarded") continue;
    invSheet.addRow({
      date: formatDateEs(inv.invoiceDateMs ?? inv.emailDateMs),
      number: inv.invoiceNumber ?? "",
      supplier: inv.supplierName ?? inv.fromName,
      nif: inv.supplierNif ?? "",
      base: inv.baseEur ?? "",
      vatRate: inv.vatRate ?? "",
      vat: inv.vatEur ?? "",
      irpf: inv.irpfEur ?? "",
      total: inv.totalEur ?? "",
      vatProfile: inv.vatProfile,
      vatLines:
        inv.vatLines.length > 0
          ? inv.vatLines
              .map((l) => `${l.rate}%: ${l.baseEur.toFixed(2)} € (IVA ${l.vatEur.toFixed(2)} €)`)
              .join(" | ")
          : "",
      status: inv.status,
      mailbox: inv.mailbox,
      linked: inv.linkedBbvaId ? "Sí" : "No",
      file: inv.fileId ? buildSupplierInvoiceExportFilename(inv) : "Sin adjunto",
    });
  }

  // Sheet 4: Facturas Emitidas
  const emitSheet = workbook.addWorksheet("Facturas Emitidas");
  emitSheet.columns = [
    { header: "Centro", key: "center", width: 24 },
    { header: "Tarjeta (EUR)", key: "card", width: 16 },
    { header: "Efectivo (EUR)", key: "cash", width: 16 },
    { header: "Total (EUR)", key: "total", width: 16 },
    { header: "Nuevos clientes", key: "clients", width: 16 },
  ];
  emitSheet.getRow(1).font = { bold: true };
  for (const center of args.preview.centersBreakdown) {
    emitSheet.addRow({
      center: center.label,
      card: center.cardEur,
      cash: center.cashEur,
      total: Math.round((center.cardEur + center.cashEur) * 100) / 100,
      clients: center.newClientsCount,
    });
  }
  emitSheet.addRow({
    center: `TOTAL (${args.preview.allBillsCount} facturas emitidas)`,
    card: args.preview.totals.cardEur,
    cash: args.preview.totals.cashEur,
    total: args.preview.totals.inputsEur,
    clients: args.preview.totals.newClientsCount,
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Generates an organized ZIP package for the gestoría:
 * - `00_Resumen_Trimestre_<periodo>.xlsx`
 * - `facturas-emitidas/Facturas-Emitidas-<periodo>.pdf` (when issued bills exist)
 * - `facturas-recibidas/YYYY-MM-DD_Proveedor_NumFactura.pdf`
 */
export async function buildGestoriaZipPackage(
  db: Db,
  input: AdminGestoriaExportInput,
): Promise<{ buffer: Buffer; filename: string }> {
  const safePeriod = sanitizeSlug(
    input.periodLabel || input.quarterKey || formatDateYmd(input.fromMs),
    "Trimestre",
  );

  const [previewRes, bbvaRes, invoicesRes] = await Promise.all([
    getAdminQuarterPreview(db, {
      fromMs: input.fromMs,
      toMs: input.toMs,
      quarterKey: input.quarterKey,
    }),
    listAdminBbvaEntries(db, { fromMs: input.fromMs, toMs: input.toMs }),
    listSupplierInvoices(db, { fromMs: input.fromMs, toMs: input.toMs }),
  ]);

  if (previewRes.isErr()) throw previewRes.error;
  if (bbvaRes.isErr()) throw bbvaRes.error;
  if (invoicesRes.isErr()) throw invoicesRes.error;

  const preview = previewRes.value;
  const bbvaItems = bbvaRes.value.items;
  const supplierInvoices = invoicesRes.value.items;

  const zip = new JSZip();

  // 1. Summary Excel workbook
  const summaryXlsx = await buildGestoriaSummaryWorkbookBuffer({
    periodLabel: safePeriod,
    preview,
    bbvaItems,
    supplierInvoices,
  });
  zip.file(`00_Resumen_Trimestre_${safePeriod}.xlsx`, summaryXlsx);

  // 2. Outgoing invoices (facturas-emitidas/)
  const emitidasFolder = zip.folder("facturas-emitidas");
  const billNumbers =
    input.billNumbers && input.billNumbers.length > 0 ? input.billNumbers : preview.allBillNumbers;
  if (emitidasFolder && billNumbers.length > 0) {
    const loadedBills = await loadQuarterBillsForPdf(db, billNumbers);
    if (loadedBills.isOk() && loadedBills.value.bills.length > 0) {
      const billsPdf = await createQuarterBillsPdfBuffer({
        bills: loadedBills.value.bills,
        summary: loadedBills.value.summary,
        periodLabel: safePeriod,
      });
      emitidasFolder.file(`Facturas-Emitidas-${safePeriod}.pdf`, billsPdf);
    }
  }

  // 3. Incoming supplier invoices (facturas-recibidas/)
  const recibidasFolder = zip.folder("facturas-recibidas");
  const confirmedWithPdf = supplierInvoices.filter(
    (inv) => inv.status === "confirmed" && Boolean(inv.fileId),
  );
  // If none confirmed yet, include all non-discarded invoices with a PDF so the ZIP is immediately useful
  const toExport =
    confirmedWithPdf.length > 0
      ? confirmedWithPdf
      : supplierInvoices.filter((inv) => inv.status !== "discarded" && Boolean(inv.fileId));

  const usedNames = new Map<string, number>();
  if (recibidasFolder) {
    for (const inv of toExport) {
      if (!inv.fileId) continue;
      const pdfBuf = await readPdfFromGridFs(db, inv.fileId);
      if (!pdfBuf) continue;

      let name = buildSupplierInvoiceExportFilename(inv);
      const count = usedNames.get(name) ?? 0;
      usedNames.set(name, count + 1);
      if (count > 0) {
        name = name.replace(/\.pdf$/i, `_${count + 1}.pdf`);
      }
      recibidasFolder.file(name, pdfBuf);
    }
  }

  const zipBuffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  return {
    buffer: zipBuffer,
    filename: `Trimestre-${safePeriod}-InAndOut.zip`,
  };
}
