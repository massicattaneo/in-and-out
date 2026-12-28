import {
  adminAnnualReportInputSchema,
  adminQuarterBillsPdfInputSchema,
  adminSupplierAnnualAuditResponseSchema,
} from "@in-and-out/domain";
import type { Context } from "hono";
import { createAnnualReportPdfBuffer } from "../../pdf/createAnnualReportPdf.js";
import { createQuarterBillsPdfBuffer } from "../../pdf/createQuarterBillsPdf.js";
import { createSupplierAuditPdfBuffer } from "../../pdf/createSupplierAuditPdf.js";
import { loadAnnualFinancialReportData } from "../../repositories/adminAnnualReport.js";
import { loadQuarterBillsForPdf } from "../../repositories/adminFinance.js";
import {
  buildBinaryDownloadResponse,
  readJsonRequestBody,
  requireAdminSession,
  type RegisterAdminFinanceRoutesOptions,
} from "./sessionGuard.js";

function formatBillsPdfFilename(periodLabel: string | undefined): string {
  const safePeriod = (periodLabel ?? "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return safePeriod ? `facturas-${safePeriod}.pdf` : "facturas.pdf";
}

export async function handleQuarterBillsPdfExport(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const bodyResult = await readJsonRequestBody(c);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminQuarterBillsPdfInputSchema.safeParse(bodyResult.body);
  if (!parsed.success) {
    return c.json({ error: "Debes indicar al menos un número de factura." }, 400);
  }

  const loaded = await loadQuarterBillsForPdf(authResult.db, parsed.data.billNumbers);
  if (loaded.isErr()) {
    options.logger.error({ err: loaded.error }, "Failed to load quarterly bills for PDF");
    return c.json({ error: loaded.error.message }, 500);
  }
  if (loaded.value.bills.length === 0) {
    return c.json({ error: "No se encontraron facturas para exportar." }, 404);
  }

  try {
    const pdfBuffer = await createQuarterBillsPdfBuffer({
      bills: loaded.value.bills,
      summary: loaded.value.summary,
      periodLabel: parsed.data.periodLabel,
    });
    return buildBinaryDownloadResponse({
      buffer: pdfBuffer,
      contentType: "application/pdf",
      filename: formatBillsPdfFilename(parsed.data.periodLabel),
    });
  } catch (error) {
    options.logger.error({ err: error }, "Failed to render quarterly bills PDF");
    return c.json({ error: "No se pudo generar el PDF de facturas." }, 500);
  }
}

export async function handleAnnualReportPdfExport(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const bodyResult = await readJsonRequestBody(c);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminAnnualReportInputSchema.safeParse(bodyResult.body);
  if (!parsed.success) {
    return c.json({ error: "Año no válido para el informe anual." }, 400);
  }

  const loaded = await loadAnnualFinancialReportData(authResult.db, parsed.data.year);
  if (loaded.isErr()) {
    options.logger.error({ err: loaded.error }, "Failed to load annual financial report data");
    return c.json({ error: loaded.error.message }, 500);
  }

  try {
    const pdfBuffer = await createAnnualReportPdfBuffer(loaded.value);
    return buildBinaryDownloadResponse({
      buffer: pdfBuffer,
      contentType: "application/pdf",
      filename: `Informe-Anual-InAndOut-${parsed.data.year}.pdf`,
    });
  } catch (error) {
    options.logger.error({ err: error }, "Failed to render annual financial report PDF");
    return c.json({ error: "No se pudo generar el informe anual PDF." }, 500);
  }
}

export async function handleSupplierAuditPdfExport(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const bodyResult = await readJsonRequestBody(c);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminSupplierAnnualAuditResponseSchema.safeParse(bodyResult.body);
  if (!parsed.success) {
    return c.json({ error: "Datos del informe anual de proveedores no válidos." }, 400);
  }

  try {
    const pdfBuffer = await createSupplierAuditPdfBuffer(parsed.data);
    return buildBinaryDownloadResponse({
      buffer: pdfBuffer,
      contentType: "application/pdf",
      filename: `Informe-Proveedores-IA-${parsed.data.year}.pdf`,
    });
  } catch (error) {
    options.logger.error({ err: error }, "Failed to render supplier audit PDF");
    return c.json({ error: "No se pudo generar el PDF del informe de proveedores." }, 500);
  }
}
