import { workerDocSchema, type WorkerDoc } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import type { Db } from "mongodb";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";
import {
  collectPdfFiles,
  parseSendDocumentsForm,
  validatePreviewPdfFiles,
  type RegisterAdminWorkerDocumentsRoutesOptions,
} from "./adminWorkerDocuments/contracts.js";
import { dispatchWorkerDocumentBatch } from "./adminWorkerDocuments/documentDispatch.js";
import { buildWorkerDocumentsPreview } from "./adminWorkerDocuments/previewAnalyzer.js";

export type {
  RegisterAdminWorkerDocumentsRoutesOptions,
  WorkerDocumentPageRef,
  WorkerDocumentPreviewMatch,
  WorkerDocumentPreviewResponse,
} from "./adminWorkerDocuments/contracts.js";
export { matchWorkerForPageText } from "./adminWorkerDocuments/workerMatcher.js";

async function authenticateAdmin(
  headers: Headers,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
) {
  if (!options.db) return { error: "Database connection unavailable", status: 503 as const };

  const desktopSession = resolveDesktopSessionFromRequest(
    headers,
    options.desktopSessionTokens,
    "admin",
  );
  if (!desktopSession || desktopSession.kind !== "admin") {
    return { error: "Admin authentication required", status: 401 as const };
  }

  const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind !== "admin") {
    return { error: "Admin session expired or invalid", status: 401 as const };
  }

  return { db: options.db, user: activeUser };
}

async function loadActiveWorkers(db: Db): Promise<WorkerDoc[]> {
  const rawWorkers = await db.collection("workers").find({}).sort({ index: 1 }).toArray();
  const workers: WorkerDoc[] = [];
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (parsed.data.deleted || parsed.data.isWaitingList) continue;
    workers.push(parsed.data);
  }
  return workers;
}

async function readMultipartFormData(c: Context): Promise<FormData | null> {
  try {
    return await c.req.formData();
  } catch {
    return null;
  }
}

async function handlePreviewWorkerDocuments(
  c: Context,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
): Promise<Response> {
  const auth = await authenticateAdmin(c.req.raw.headers, options);
  if ("error" in auth) return c.json({ error: auth.error }, auth.status);

  const formData = await readMultipartFormData(c);
  if (!formData) {
    return c.json({ error: "Expected multipart/form-data payload" }, 400);
  }

  const files = collectPdfFiles(formData);
  const validationError = validatePreviewPdfFiles(files);
  if (validationError) {
    return c.json({ error: validationError }, 400);
  }

  try {
    const workers = await loadActiveWorkers(auth.db);
    const response = await buildWorkerDocumentsPreview(files, workers);
    return c.json(response, 200);
  } catch (error) {
    options.logger.error({ err: error }, "Failed to preview worker PDF documents");
    return c.json({ error: "No se pudieron analizar los archivos PDF." }, 500);
  }
}

async function handleSendWorkerDocuments(
  c: Context,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
): Promise<Response> {
  const auth = await authenticateAdmin(c.req.raw.headers, options);
  if ("error" in auth) return c.json({ error: auth.error }, auth.status);

  if (!options.mailer) {
    return c.json({ error: "El servicio de correo no está disponible." }, 503);
  }

  const formData = await readMultipartFormData(c);
  if (!formData) {
    return c.json({ error: "Expected multipart/form-data payload" }, 400);
  }

  const parsedForm = parseSendDocumentsForm(formData);
  if (!parsedForm.ok) {
    return c.json({ error: parsedForm.error }, 400);
  }

  try {
    const workers = await loadActiveWorkers(auth.db);
    const result = await dispatchWorkerDocumentBatch({
      files: parsedForm.files,
      workers,
      assignments: parsedForm.assignments,
      subject: parsedForm.subject,
      mailer: options.mailer,
      logger: options.logger,
    });
    return c.json(result, 200);
  } catch (error) {
    options.logger.error({ err: error }, "Failed to process worker document batch send");
    return c.json({ error: "Error procesando el envío de documentos." }, 500);
  }
}

/**
 * Registers:
 * - `POST /api/admin/worker-documents/preview`
 * - `POST /api/admin/worker-documents/send`
 */
export function registerAdminWorkerDocumentsRoutes(
  app: Hono,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
): void {
  app.post("/api/admin/worker-documents/preview", (c) => handlePreviewWorkerDocuments(c, options));
  app.post("/api/admin/worker-documents/send", (c) => handleSendWorkerDocuments(c, options));
}
