import { adminBbvaExportInputSchema } from "@in-and-out/domain";
import type { Context } from "hono";
import {
  buildAdminBbvaExportFilename,
  buildAdminBbvaXlsxBuffer,
  importAdminBbvaCsvFiles,
  listAdminBbvaEntries,
} from "../../repositories/adminFinance.js";
import {
  buildBinaryDownloadResponse,
  readJsonRequestBody,
  readMultipartRequestForm,
  requireAdminSession,
  type RegisterAdminFinanceRoutesOptions,
} from "./sessionGuard.js";

const MAX_CSV_FILES = 24;
const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB per file

const CSV_MIME_TYPES = new Set([
  "",
  "text/csv",
  "application/vnd.ms-excel",
  "text/plain",
  "application/csv",
]);

function isValidCsvFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".csv") || CSV_MIME_TYPES.has(file.type);
}

async function extractValidatedCsvBuffers(
  form: FormData,
): Promise<{ ok: true; buffers: Buffer[] } | { ok: false; error: string }> {
  const uploadedEntries = [
    ...form.getAll("files"),
    ...form.getAll("file"),
    ...form.getAll("fileUpload"),
  ];
  const files = uploadedEntries.filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return { ok: false, error: "Sube al menos un archivo CSV de BBVA." };
  }
  if (files.length > MAX_CSV_FILES) {
    return { ok: false, error: `Máximo ${MAX_CSV_FILES} archivos por carga.` };
  }

  const buffers: Buffer[] = [];
  for (const file of files) {
    if (!isValidCsvFile(file)) {
      return { ok: false, error: `El archivo "${file.name}" no es un CSV válido.` };
    }
    if (file.size <= 0 || file.size > MAX_CSV_BYTES) {
      return {
        ok: false,
        error: `El archivo "${file.name}" debe pesar entre 1 byte y 10 MB.`,
      };
    }
    buffers.push(Buffer.from(await file.arrayBuffer()));
  }

  return { ok: true, buffers };
}

export async function handleBbvaCsvUpload(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const formResult = await readMultipartRequestForm(c);
  if (!formResult.ok) return formResult.response;

  const csvResult = await extractValidatedCsvBuffers(formResult.form);
  if (!csvResult.ok) return c.json({ error: csvResult.error }, 400);

  const result = await importAdminBbvaCsvFiles(authResult.db, csvResult.buffers);
  if (result.isErr()) {
    options.logger.error({ err: result.error }, "Failed to import BBVA CSV files");
    return c.json({ error: result.error.message }, 500);
  }

  return c.json(result.value, 200);
}

export async function handleBbvaXlsxExport(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<Response> {
  const authResult = await requireAdminSession(c, options);
  if (authResult instanceof Response) return authResult;

  const bodyResult = await readJsonRequestBody(c);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminBbvaExportInputSchema.safeParse(bodyResult.body);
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
    return buildBinaryDownloadResponse({
      buffer: xlsxBuffer,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename,
    });
  } catch (error) {
    options.logger.error({ err: error }, "Failed to build BBVA XLSX export");
    return c.json({ error: "No se pudo generar el archivo XLSX." }, 500);
  }
}
