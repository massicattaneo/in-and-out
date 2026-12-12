import {
  adminAnnualReportInputSchema,
  adminBbvaExportInputSchema,
  adminGestoriaExportInputSchema,
  adminQuarterBillsPdfInputSchema,
  type getPinoLogger,
} from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import { ObjectId, type Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { EmailInvoicesEnvConfig } from "../config/env.js";
import { createAnnualReportPdfBuffer } from "../pdf/createAnnualReportPdf.js";
import { createQuarterBillsPdfBuffer } from "../pdf/createQuarterBillsPdf.js";
import { loadAnnualFinancialReportData } from "../repositories/adminAnnualReport.js";
import {
  buildAdminBbvaExportFilename,
  buildAdminBbvaXlsxBuffer,
  importAdminBbvaCsvFiles,
  listAdminBbvaEntries,
  loadQuarterBillsForPdf,
} from "../repositories/adminFinance.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";
import {
  MAX_ATTACHMENT_BYTES,
  readPdfFromGridFs,
  SUPPLIER_INVOICES_COLLECTION,
  uploadSupplierInvoiceManual,
} from "../repositories/emailInvoiceSync.js";
import { buildGestoriaZipPackage } from "../repositories/gestoriaZipExport.js";

const MAX_CSV_FILES = 24;
const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB per file

export interface RegisterAdminFinanceRoutesOptions {
  db?: Db;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  emailInvoices?: EmailInvoicesEnvConfig;
  logger: ReturnType<typeof getPinoLogger>;
}

function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function requireAdminSession(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<{ db: Db } | Response> {
  if (!options.db) {
    return c.json({ error: "Database connection unavailable" }, 503);
  }

  const bearer = extractBearerToken(c.req.raw.headers);
  const desktopSession = bearer ? options.desktopSessionTokens.verifyToken(bearer) : null;
  if (!desktopSession || desktopSession.kind !== "admin") {
    return c.json({ error: "Admin authentication required" }, 401);
  }

  const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind !== "admin") {
    return c.json({ error: "Admin session expired or invalid" }, 401);
  }

  return { db: options.db };
}

/**
 * Registers binary admin finance routes:
 * - `POST /api/admin/finance/bbva-upload` (multipart CSV upload & deduplicated import)
 * - `POST /api/admin/finance/bbva-export` (server-side `.xlsx` export of BBVA entries)
 */
export function registerAdminFinanceRoutes(
  app: Hono,
  options: RegisterAdminFinanceRoutesOptions,
): void {
  app.post("/api/admin/finance/bbva-upload", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const uploadedEntries = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
      ...formData.getAll("fileUpload"),
    ];

    const files = uploadedEntries.filter((entry): entry is File => entry instanceof File);
    if (files.length === 0) {
      return c.json({ error: "Sube al menos un archivo CSV de BBVA." }, 400);
    }

    if (files.length > MAX_CSV_FILES) {
      return c.json({ error: `Máximo ${MAX_CSV_FILES} archivos por carga.` }, 400);
    }

    const buffers: Buffer[] = [];
    for (const file of files) {
      const lowerName = file.name.toLowerCase();
      const isCsvName = lowerName.endsWith(".csv");
      const isCsvMime =
        file.type === "" ||
        file.type === "text/csv" ||
        file.type === "application/vnd.ms-excel" ||
        file.type === "text/plain" ||
        file.type === "application/csv";

      if (!isCsvName && !isCsvMime) {
        return c.json({ error: `El archivo "${file.name}" no es un CSV válido.` }, 400);
      }

      if (file.size <= 0 || file.size > MAX_CSV_BYTES) {
        return c.json(
          { error: `El archivo "${file.name}" debe pesar entre 1 byte y 10 MB.` },
          400,
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      buffers.push(Buffer.from(arrayBuffer));
    }

    const result = await importAdminBbvaCsvFiles(authResult.db, buffers);
    if (result.isErr()) {
      options.logger.error({ err: result.error }, "Failed to import BBVA CSV files");
      return c.json({ error: result.error.message }, 500);
    }

    return c.json(result.value, 200);
  });

  app.post("/api/admin/finance/bbva-export", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Expected JSON payload" }, 400);
    }

    const parsed = adminBbvaExportInputSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Parámetros de exportación no válidos." }, 400);
    }

    const listResult = await listAdminBbvaEntries(authResult.db, {
      fromMs: parsed.data.fromMs,
      toMs: parsed.data.toMs,
    });
    if (listResult.isErr()) {
      options.logger.error({ err: listResult.error }, "Failed to load BBVA entries for export");
      return c.json({ error: listResult.error.message }, 500);
    }

    try {
      const xlsxBuffer = await buildAdminBbvaXlsxBuffer(
        listResult.value.items,
        parsed.data.checkedIds,
      );
      const filename = buildAdminBbvaExportFilename(parsed.data.periodLabel);

      return new Response(new Uint8Array(xlsxBuffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      options.logger.error({ err: error }, "Failed to build BBVA XLSX export");
      return c.json({ error: "No se pudo generar el archivo XLSX." }, 500);
    }
  });

  app.post("/api/admin/finance/bills-pdf", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Expected JSON payload" }, 400);
    }

    const parsed = adminQuarterBillsPdfInputSchema.safeParse(body);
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

      const safePeriod = (parsed.data.periodLabel ?? "")
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
      const filename = safePeriod ? `facturas-${safePeriod}.pdf` : "facturas.pdf";

      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      options.logger.error({ err: error }, "Failed to render quarterly bills PDF");
      return c.json({ error: "No se pudo generar el PDF de facturas." }, 500);
    }
  });

  app.post("/api/admin/finance/annual-report-pdf", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Expected JSON payload" }, 400);
    }

    const parsed = adminAnnualReportInputSchema.safeParse(body);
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
      const filename = `Informe-Anual-InAndOut-${parsed.data.year}.pdf`;
      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      options.logger.error({ err: error }, "Failed to render annual financial report PDF");
      return c.json({ error: "No se pudo generar el informe anual PDF." }, 500);
    }
  });

  app.get("/api/admin/finance/supplier-invoices/:id/pdf", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    const invoiceId = c.req.param("id");
    if (!ObjectId.isValid(invoiceId)) {
      return c.json({ error: "Identificador de factura no válido." }, 400);
    }

    const doc = await authResult.db
      .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
      .findOne({ _id: new ObjectId(invoiceId) });
    if (!doc || !doc.fileId) {
      return c.json({ error: "Esta factura no tiene un PDF adjunto." }, 404);
    }

    const fileId =
      doc.fileId instanceof ObjectId ? doc.fileId.toHexString() : String(doc.fileId);
    const pdfBuffer = await readPdfFromGridFs(authResult.db, fileId);
    if (!pdfBuffer) {
      return c.json({ error: "Archivo PDF no encontrado en el almacenamiento." }, 404);
    }

    const safeName = (typeof doc.fileName === "string" ? doc.fileName : "factura.pdf")
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    const isDownload = c.req.query("download") === "1";

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeName}"`,
        "Cache-Control": "no-store",
      },
    });
  });

  app.post("/api/admin/finance/supplier-invoices/upload", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const rawFile = formData.get("file") ?? formData.get("files");
    if (!(rawFile instanceof File)) {
      return c.json({ error: "Debes seleccionar un archivo PDF o imagen (JPG/PNG)." }, 400);
    }

    if (rawFile.size <= 0 || rawFile.size > MAX_ATTACHMENT_BYTES) {
      return c.json({ error: "El archivo debe pesar entre 1 byte y 15 MB." }, 400);
    }

    const lowerName = rawFile.name.toLowerCase();
    const isAllowed =
      rawFile.type === "application/pdf" ||
      rawFile.type === "image/jpeg" ||
      rawFile.type === "image/png" ||
      /\.(?:pdf|jpe?g|png)$/i.test(lowerName);
    if (!isAllowed) {
      return c.json({ error: "Solo se admiten archivos PDF, JPG o PNG." }, 400);
    }

    const attachToInvoiceIdRaw = formData.get("attachToInvoiceId");
    const attachToInvoiceId =
      typeof attachToInvoiceIdRaw === "string" && attachToInvoiceIdRaw.trim()
        ? attachToInvoiceIdRaw.trim()
        : undefined;
    const defaultDateMsRaw = formData.get("defaultDateMs");
    const defaultDateMs =
      typeof defaultDateMsRaw === "string" && Number.isFinite(Number(defaultDateMsRaw))
        ? Number(defaultDateMsRaw)
        : undefined;

    const buffer = Buffer.from(await rawFile.arrayBuffer());
    const result = await uploadSupplierInvoiceManual(authResult.db, {
      fileBuffer: buffer,
      fileName: rawFile.name || "factura.pdf",
      mimeType: rawFile.type || "application/pdf",
      attachToInvoiceId,
      defaultDateMs,
      aiFallback: {
        enabled: Boolean(options.emailInvoices?.aiFallbackEnabled),
        provider: options.emailInvoices?.aiProvider,
        apiKey: options.emailInvoices?.geminiApiKey,
        model: options.emailInvoices?.geminiModel,
        ollamaBaseUrl: options.emailInvoices?.ollamaBaseUrl,
        ollamaModel: options.emailInvoices?.ollamaModel,
      },
    });

    if (result.isErr()) {
      options.logger.error({ err: result.error }, "Failed to upload manual supplier invoice");
      return c.json({ error: result.error.message }, 500);
    }

    return c.json(result.value, 200);
  });

  app.post("/api/admin/finance/supplier-invoices/export", async (c) => {
    const authResult = await requireAdminSession(c, options);
    if (authResult instanceof Response) return authResult;

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Expected JSON payload" }, 400);
    }

    const parsed = adminGestoriaExportInputSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Parámetros no válidos para exportar el paquete gestoría." }, 400);
    }

    try {
      const { buffer, filename } = await buildGestoriaZipPackage(authResult.db, parsed.data);
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      options.logger.error({ err: error }, "Failed to build gestoria ZIP package");
      return c.json({ error: "No se pudo generar el archivo ZIP para la gestoría." }, 500);
    }
  });
}
