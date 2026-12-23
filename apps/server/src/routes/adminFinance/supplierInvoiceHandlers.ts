import { adminGestoriaExportInputSchema } from "@in-and-out/domain";
import type { Context } from "hono";
import { ObjectId } from "mongodb";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import {
  MAX_ATTACHMENT_BYTES,
  readPdfFromGridFs,
  SUPPLIER_INVOICES_COLLECTION,
  uploadSupplierInvoiceManual,
} from "../../repositories/emailInvoiceSync.js";
import { buildGestoriaZipPackage } from "../../repositories/gestoriaZipExport.js";
import type { InvoiceAiFallbackConfig } from "../../repositories/supplierInvoiceParser.js";
import {
  buildBinaryDownloadResponse,
  readJsonRequestBody,
  readMultipartRequestForm,
  requireAdminSession,
  type RegisterAdminFinanceRoutesOptions,
} from "./sessionGuard.js";

const ALLOWED_SUPPLIER_INVOICE_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);

interface ValidatedSupplierInvoiceUpload {
  file: File;
  attachToInvoiceId?: string;
  defaultDateMs?: number;
}

function isAllowedSupplierInvoiceFile(file: File): boolean {
  return (
    ALLOWED_SUPPLIER_INVOICE_MIMES.has(file.type) ||
    /\.(?:pdf|jpe?g|png)$/i.test(file.name.toLowerCase())
  );
}

function parseOptionalTrimmedField(form: FormData, key: string): string | undefined {
  const raw = form.get(key);
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed || undefined;
}

function parseOptionalNumericField(form: FormData, key: string): number | undefined {
  const raw = form.get(key);
  if (typeof raw !== "string") return undefined;
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function extractValidatedSupplierInvoiceUpload(
  form: FormData,
): { ok: true; payload: ValidatedSupplierInvoiceUpload } | { ok: false; error: string } {
  const rawFile = form.get("file") ?? form.get("files");
  if (!(rawFile instanceof File)) {
    return { ok: false, error: "Debes seleccionar un archivo PDF o imagen (JPG/PNG)." };
  }
  if (rawFile.size <= 0 || rawFile.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: "El archivo debe pesar entre 1 byte y 15 MB." };
  }
  if (!isAllowedSupplierInvoiceFile(rawFile)) {
    return { ok: false, error: "Solo se admiten archivos PDF, JPG o PNG." };
  }

  return {
    ok: true,
    payload: {
      file: rawFile,
      attachToInvoiceId: parseOptionalTrimmedField(form, "attachToInvoiceId"),
      defaultDateMs: parseOptionalNumericField(form, "defaultDateMs"),
    },
  };
}

function buildAiFallbackConfig(
  emailInvoices: EmailInvoicesEnvConfig | undefined,
): InvoiceAiFallbackConfig {
  if (!emailInvoices) {
    return { enabled: false };
  }
  return {
    enabled: Boolean(emailInvoices.aiFallbackEnabled),
    provider: emailInvoices.aiProvider,
    apiKey: emailInvoices.geminiApiKey,
    model: emailInvoices.geminiModel,
    ollamaBaseUrl: emailInvoices.ollamaBaseUrl,
    ollamaModel: emailInvoices.ollamaModel,
    ollamaStructuringModel: emailInvoices.ollamaStructuringModel,
  };
}

export async function handleSupplierInvoicePdfDownload(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const invoiceId = c.req.param("id");
  if (!invoiceId || !ObjectId.isValid(invoiceId)) {
    return c.json({ error: "Identificador de factura no válido." }, 400);
  }

  const doc = await authResult.db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .findOne({ _id: new ObjectId(invoiceId) });
  if (!doc || !doc.fileId) {
    return c.json({ error: "Esta factura no tiene un PDF adjunto." }, 404);
  }

  const fileId = doc.fileId instanceof ObjectId ? doc.fileId.toHexString() : String(doc.fileId);
  const pdfBuffer = await readPdfFromGridFs(authResult.db, fileId);
  if (!pdfBuffer) {
    return c.json({ error: "Archivo PDF no encontrado en el almacenamiento." }, 404);
  }

  const rawFileName = typeof doc.fileName === "string" ? doc.fileName : "factura.pdf";
  const safeName = rawFileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const disposition = c.req.query("download") === "1" ? "attachment" : "inline";

  return buildBinaryDownloadResponse({
    buffer: pdfBuffer,
    contentType: "application/pdf",
    filename: safeName,
    disposition,
  });
}

export async function handleSupplierInvoiceUpload(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const formResult = await readMultipartRequestForm(c);
  if (!formResult.ok) return formResult.response;

  const uploadResult = extractValidatedSupplierInvoiceUpload(formResult.form);
  if (!uploadResult.ok) return c.json({ error: uploadResult.error }, 400);

  const { file, attachToInvoiceId, defaultDateMs } = uploadResult.payload;
  const buffer = Buffer.from(await file.arrayBuffer());
  const result = await uploadSupplierInvoiceManual(authResult.db, {
    fileBuffer: buffer,
    fileName: file.name || "factura.pdf",
    mimeType: file.type || "application/pdf",
    attachToInvoiceId,
    defaultDateMs,
    aiFallback: buildAiFallbackConfig(options.emailInvoices),
  });

  if (result.isErr()) {
    options.logger.error({ err: result.error }, "Failed to upload manual supplier invoice");
    return c.json({ error: result.error.message }, 500);
  }

  return c.json(result.value, 200);
}

export async function handleGestoriaZipExport(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const bodyResult = await readJsonRequestBody(c);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminGestoriaExportInputSchema.safeParse(bodyResult.body);
  if (!parsed.success) {
    return c.json({ error: "Parámetros no válidos para exportar el paquete gestoría." }, 400);
  }

  try {
    const { buffer, filename } = await buildGestoriaZipPackage(authResult.db, parsed.data);
    return buildBinaryDownloadResponse({
      buffer,
      contentType: "application/zip",
      filename,
    });
  } catch (error) {
    options.logger.error({ err: error }, "Failed to build gestoria ZIP package");
    return c.json({ error: "No se pudo generar el archivo ZIP para la gestoría." }, 500);
  }
}
