import type {
  AdminBbvaEntry,
  AdminGestoriaExportInput,
  AdminQuarterPreviewResponse,
  AdminSupplierListItem,
  SupplierInvoice,
} from "@in-and-out/domain";
import JSZip from "jszip";
import type { Db } from "mongodb";
import { createQuarterBillsPdfBuffer } from "../pdf/createQuarterBillsPdf.js";
import {
  getAdminQuarterPreview,
  listAdminBbvaEntries,
  loadQuarterBillsForPdf,
} from "./adminFinance.js";
import type { QuarterBillPdfGroup } from "./adminFinance/quarterBills.js";
import { listSupplierInvoices, readPdfFromGridFs } from "./emailInvoiceSync.js";
import { listAdminSuppliers } from "./suppliers.js";
import {
  buildSupplierInvoiceExportFilename,
  formatDateYmd,
  sanitizeSlug,
} from "./gestoriaZipExport/exportFormatting.js";
import { buildGestoriaSummaryWorkbookBuffer } from "./gestoriaZipExport/summaryWorkbook.js";

export { buildSupplierInvoiceExportFilename } from "./gestoriaZipExport/exportFormatting.js";
export { buildGestoriaSummaryWorkbookBuffer } from "./gestoriaZipExport/summaryWorkbook.js";

interface GestoriaPeriodRecords {
  preview: AdminQuarterPreviewResponse;
  bbvaItems: readonly AdminBbvaEntry[];
  supplierInvoices: readonly SupplierInvoice[];
  suppliers: readonly AdminSupplierListItem[];
}

async function loadGestoriaPeriodRecords(
  db: Db,
  input: AdminGestoriaExportInput,
): Promise<GestoriaPeriodRecords> {
  const [previewRes, bbvaRes, invoicesRes, suppliersRes] = await Promise.all([
    getAdminQuarterPreview(db, {
      fromMs: input.fromMs,
      toMs: input.toMs,
      quarterKey: input.quarterKey,
    }),
    listAdminBbvaEntries(db, { fromMs: input.fromMs, toMs: input.toMs }),
    listSupplierInvoices(db, { fromMs: input.fromMs, toMs: input.toMs }),
    listAdminSuppliers(db, { fromMs: input.fromMs, toMs: input.toMs }),
  ]);

  if (previewRes.isErr()) throw previewRes.error;
  if (bbvaRes.isErr()) throw bbvaRes.error;
  if (invoicesRes.isErr()) throw invoicesRes.error;

  return {
    preview: previewRes.value,
    bbvaItems: bbvaRes.value.items,
    supplierInvoices: invoicesRes.value.items,
    suppliers: suppliersRes.isOk() ? suppliersRes.value.items : [],
  };
}

async function appendIssuedBillsPdfToZip(params: {
  zip: JSZip;
  loadedBills: {
    bills: QuarterBillPdfGroup[];
    summary: Parameters<typeof createQuarterBillsPdfBuffer>[0]["summary"];
  } | null;
  safePeriod: string;
}): Promise<void> {
  const emitidasFolder = params.zip.folder("facturas-emitidas");
  if (!emitidasFolder || !params.loadedBills || params.loadedBills.bills.length === 0) return;

  const billsPdf = await createQuarterBillsPdfBuffer({
    bills: params.loadedBills.bills,
    summary: params.loadedBills.summary,
    periodLabel: params.safePeriod,
  });
  emitidasFolder.file(`Facturas-Emitidas-${params.safePeriod}.pdf`, billsPdf);
}

function selectSupplierInvoicesForZip(
  supplierInvoices: readonly SupplierInvoice[],
): SupplierInvoice[] {
  const confirmedWithPdf = supplierInvoices.filter(
    (inv) => inv.status === "confirmed" && Boolean(inv.fileId),
  );
  if (confirmedWithPdf.length > 0) return confirmedWithPdf;

  // If none confirmed yet, include all non-discarded invoices with a PDF so the ZIP is immediately useful
  return supplierInvoices.filter((inv) => inv.status !== "discarded" && Boolean(inv.fileId));
}

function resolveUniqueZipFilename(usedNames: Map<string, number>, baseName: string): string {
  const count = usedNames.get(baseName) ?? 0;
  usedNames.set(baseName, count + 1);
  if (count === 0) return baseName;
  return baseName.replace(/\.pdf$/i, `_${count + 1}.pdf`);
}

async function appendReceivedInvoicePdfsToZip(
  db: Db,
  zip: JSZip,
  supplierInvoices: readonly SupplierInvoice[],
): Promise<void> {
  const recibidasFolder = zip.folder("facturas-recibidas");
  if (!recibidasFolder) return;

  const toExport = selectSupplierInvoicesForZip(supplierInvoices);
  const usedNames = new Map<string, number>();

  for (const inv of toExport) {
    if (!inv.fileId) continue;
    const pdfBuf = await readPdfFromGridFs(db, inv.fileId);
    if (!pdfBuf) continue;

    const uniqueName = resolveUniqueZipFilename(usedNames, buildSupplierInvoiceExportFilename(inv));
    recibidasFolder.file(uniqueName, pdfBuf);
  }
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
  const records = await loadGestoriaPeriodRecords(db, input);
  const zip = new JSZip();

  const billNumbers =
    input.billNumbers && input.billNumbers.length > 0
      ? input.billNumbers
      : records.preview.allBillNumbers;
  const loadedBillsRes =
    billNumbers.length > 0 ? await loadQuarterBillsForPdf(db, billNumbers) : null;
  const loadedBills = loadedBillsRes && loadedBillsRes.isOk() ? loadedBillsRes.value : null;

  const summaryXlsx = await buildGestoriaSummaryWorkbookBuffer({
    periodLabel: safePeriod,
    preview: records.preview,
    bbvaItems: records.bbvaItems,
    supplierInvoices: records.supplierInvoices,
    suppliers: records.suppliers,
    issuedBills: loadedBills?.bills,
  });
  zip.file(`00_Resumen_Trimestre_${safePeriod}.xlsx`, summaryXlsx);

  await appendIssuedBillsPdfToZip({ zip, loadedBills, safePeriod });
  await appendReceivedInvoicePdfsToZip(db, zip, records.supplierInvoices);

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
