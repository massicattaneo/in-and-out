import { workerDocSchema, type getPinoLogger, type WorkerDoc } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import { PDFDocument } from "pdf-lib";
import { extractText } from "unpdf";
import { z } from "zod";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { buildWorkerDocumentEmailMessage, type AuthMailer } from "../auth/mailer.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";

const MAX_PDF_FILES = 20;
const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB per PDF

export interface RegisterAdminWorkerDocumentsRoutesOptions {
  db?: Db;
  mailer?: AuthMailer;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

export interface WorkerDocumentPageRef {
  fileIndex: number;
  fileName: string;
  pageNumber: number;
  excerpt: string;
}

export interface WorkerDocumentPreviewMatch {
  workerId: string;
  workerIndex: number;
  workerLabel: string;
  workerFullName: string;
  email: string | null;
  pages: WorkerDocumentPageRef[];
  selected: boolean;
}

export interface WorkerDocumentPreviewResponse {
  totalFiles: number;
  totalPages: number;
  workers: Array<{
    workerId: string;
    workerIndex: number;
    workerLabel: string;
    workerFullName: string;
    email: string | null;
  }>;
  matches: WorkerDocumentPreviewMatch[];
  unmatchedPages: WorkerDocumentPageRef[];
}

const sendAssignmentsSchema = z.array(
  z.object({
    workerIndex: z.number().int(),
    pages: z
      .array(
        z.object({
          fileIndex: z.number().int().min(0),
          pageNumber: z.number().int().min(1),
        }),
      )
      .min(1),
  }),
);

function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

/** Normalizes text for accent-insensitive, case-insensitive, whitespace-collapsed matching. */
function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@._\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildExcerpt(pageText: string): string {
  const compact = pageText.replace(/\s+/g, " ").trim();
  if (compact.length <= 140) return compact;
  return `${compact.slice(0, 140)}…`;
}

function sanitizeFilenameSegment(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "documento";
}

/**
 * Matches extracted PDF page text against active non-waiting-list workers.
 * Supports full name exact match, order-independent token match (e.g. Spanish payroll "Apellidos Nombre"),
 * and email match.
 */
export function matchWorkerForPageText(
  pageText: string,
  workers: readonly WorkerDoc[],
): WorkerDoc | null {
  const normalizedPage = normalizeForMatch(pageText);
  if (!normalizedPage) return null;

  let bestWorker: WorkerDoc | null = null;
  let bestScore = 0;

  for (const worker of workers) {
    const emailNorm = normalizeForMatch(worker.email ?? "");
    if (emailNorm && emailNorm.includes("@") && normalizedPage.includes(emailNorm)) {
      return worker;
    }

    const fullNameNorm = normalizeForMatch(worker.fullName);
    if (fullNameNorm.length >= 4 && normalizedPage.includes(fullNameNorm)) {
      const score = 100 + fullNameNorm.length;
      if (score > bestScore) {
        bestScore = score;
        bestWorker = worker;
      }
      continue;
    }

    const tokens = fullNameNorm
      .split(" ")
      .filter((t) => t.length >= 3);
    if (tokens.length >= 2) {
      const matchedTokens = tokens.filter((t) => normalizedPage.includes(t));
      // Require all tokens to match (or at least 2 significant tokens if worker has 3+ names)
      const minRequired = tokens.length >= 3 ? Math.max(2, tokens.length - 1) : tokens.length;
      if (matchedTokens.length >= minRequired) {
        const score = matchedTokens.length * 20 + matchedTokens.join("").length;
        if (score > bestScore) {
          bestScore = score;
          bestWorker = worker;
        }
      }
    }
  }

  return bestWorker;
}

function collectPdfFiles(formData: FormData): File[] {
  const candidates = [...formData.getAll("files"), ...formData.getAll("file")];
  return candidates.filter((entry): entry is File => entry instanceof File);
}

async function authenticateAdmin(
  headers: Headers,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
) {
  if (!options.db) return { error: "Database connection unavailable", status: 503 as const };

  const bearer = extractBearerToken(headers);
  const desktopSession = bearer ? options.desktopSessionTokens.verifyToken(bearer) : null;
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

/**
 * Registers:
 * - `POST /api/admin/worker-documents/preview`
 * - `POST /api/admin/worker-documents/send`
 */
export function registerAdminWorkerDocumentsRoutes(
  app: Hono,
  options: RegisterAdminWorkerDocumentsRoutesOptions,
): void {
  app.post("/api/admin/worker-documents/preview", async (c) => {
    const auth = await authenticateAdmin(c.req.raw.headers, options);
    if ("error" in auth) return c.json({ error: auth.error }, auth.status);

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const files = collectPdfFiles(formData);
    if (files.length === 0) {
      return c.json({ error: "Sube al menos un archivo PDF." }, 400);
    }
    if (files.length > MAX_PDF_FILES) {
      return c.json({ error: `Máximo ${MAX_PDF_FILES} archivos PDF por envío.` }, 400);
    }

    for (const file of files) {
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        return c.json({ error: `El archivo "${file.name}" no es un PDF válido.` }, 400);
      }
      if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
        return c.json(
          { error: `El archivo "${file.name}" supera el límite de 20 MB o está vacío.` },
          400,
        );
      }
    }

    try {
      const workers = await loadActiveWorkers(auth.db);
      const matchesByWorker = new Map<number, WorkerDocumentPreviewMatch>();
      const unmatchedPages: WorkerDocumentPageRef[] = [];
      let totalPages = 0;

      for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
        const file = files[fileIndex]!;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractText(bytes, { mergePages: false });
        const pageTexts = Array.isArray(extracted.text)
          ? extracted.text
          : [String(extracted.text ?? "")];

        for (let pageIdx = 0; pageIdx < pageTexts.length; pageIdx += 1) {
          totalPages += 1;
          const pageText = pageTexts[pageIdx] ?? "";
          const pageRef: WorkerDocumentPageRef = {
            fileIndex,
            fileName: file.name,
            pageNumber: pageIdx + 1,
            excerpt: buildExcerpt(pageText),
          };

          const matchedWorker = matchWorkerForPageText(pageText, workers);
          if (!matchedWorker) {
            unmatchedPages.push(pageRef);
            continue;
          }

          const existing = matchesByWorker.get(matchedWorker.index);
          const cleanEmail = matchedWorker.email?.trim() || null;
          if (!existing) {
            matchesByWorker.set(matchedWorker.index, {
              workerId: matchedWorker.id,
              workerIndex: matchedWorker.index,
              workerLabel: matchedWorker.label,
              workerFullName: matchedWorker.fullName,
              email: cleanEmail,
              pages: [pageRef],
              selected: Boolean(cleanEmail),
            });
          } else {
            existing.pages.push(pageRef);
          }
        }
      }

      const matches = Array.from(matchesByWorker.values()).sort(
        (a, b) => a.workerIndex - b.workerIndex,
      );

      const response: WorkerDocumentPreviewResponse = {
        totalFiles: files.length,
        totalPages,
        workers: workers.map((w) => ({
          workerId: w.id,
          workerIndex: w.index,
          workerLabel: w.label,
          workerFullName: w.fullName,
          email: w.email?.trim() || null,
        })),
        matches,
        unmatchedPages,
      };

      return c.json(response, 200);
    } catch (error) {
      options.logger.error({ err: error }, "Failed to preview worker PDF documents");
      return c.json({ error: "No se pudieron analizar los archivos PDF." }, 500);
    }
  });

  app.post("/api/admin/worker-documents/send", async (c) => {
    const auth = await authenticateAdmin(c.req.raw.headers, options);
    if ("error" in auth) return c.json({ error: auth.error }, auth.status);

    if (!options.mailer) {
      return c.json({ error: "El servicio de correo no está disponible." }, 503);
    }

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const rawSubject = formData.get("subject");
    const subject = typeof rawSubject === "string" ? rawSubject.trim() : "";
    if (!subject || subject.length > 200) {
      return c.json({ error: "El título del correo es obligatorio (máx. 200 caracteres)." }, 400);
    }

    const rawAssignments = formData.get("assignments");
    if (typeof rawAssignments !== "string") {
      return c.json({ error: "Faltan las asignaciones de páginas." }, 400);
    }

    let parsedAssignments: z.infer<typeof sendAssignmentsSchema>;
    try {
      parsedAssignments = sendAssignmentsSchema.parse(JSON.parse(rawAssignments));
    } catch {
      return c.json({ error: "Formato de asignaciones inválido." }, 400);
    }

    if (parsedAssignments.length === 0) {
      return c.json({ error: "Selecciona al menos un empleado para enviar." }, 400);
    }

    const files = collectPdfFiles(formData);
    if (files.length === 0) {
      return c.json({ error: "Faltan los archivos PDF originales." }, 400);
    }

    try {
      const workers = await loadActiveWorkers(auth.db);
      const workerByIndex = new Map<number, WorkerDoc>(workers.map((w) => [w.index, w]));

      const loadedPdfs: PDFDocument[] = [];
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        loadedPdfs.push(await PDFDocument.load(bytes));
      }

      const sent: Array<{
        workerIndex: number;
        workerLabel: string;
        email: string;
        pageCount: number;
      }> = [];
      const failed: Array<{
        workerIndex: number;
        workerLabel: string;
        reason: string;
      }> = [];

      const safeSubjectSlug = sanitizeFilenameSegment(subject);

      for (const assignment of parsedAssignments) {
        const worker = workerByIndex.get(assignment.workerIndex);
        if (!worker) {
          failed.push({
            workerIndex: assignment.workerIndex,
            workerLabel: `Empleado #${assignment.workerIndex}`,
            reason: "Empleado no encontrado o inactivo",
          });
          continue;
        }

        const email = worker.email?.trim() ?? "";
        if (!email) {
          failed.push({
            workerIndex: worker.index,
            workerLabel: worker.label,
            reason: "Sin correo electrónico configurado",
          });
          continue;
        }

        try {
          const outPdf = await PDFDocument.create();
          let copiedCount = 0;

          for (const ref of assignment.pages) {
            const srcPdf = loadedPdfs[ref.fileIndex];
            if (!srcPdf) continue;
            const pageIdx = ref.pageNumber - 1;
            if (pageIdx < 0 || pageIdx >= srcPdf.getPageCount()) continue;
            const [copiedPage] = await outPdf.copyPages(srcPdf, [pageIdx]);
            if (copiedPage) {
              outPdf.addPage(copiedPage);
              copiedCount += 1;
            }
          }

          if (copiedCount === 0) {
            failed.push({
              workerIndex: worker.index,
              workerLabel: worker.label,
              reason: "No se encontraron páginas válidas para adjuntar",
            });
            continue;
          }

          const pdfBytes = await outPdf.save();
          const filename = `${safeSubjectSlug}-${sanitizeFilenameSegment(worker.label)}.pdf`;

          await options.mailer.sendEmail(
            buildWorkerDocumentEmailMessage({
              email,
              workerName: worker.label,
              subject,
              filename,
              pdfBuffer: Buffer.from(pdfBytes),
            }),
          );

          sent.push({
            workerIndex: worker.index,
            workerLabel: worker.label,
            email,
            pageCount: copiedCount,
          });
        } catch (err) {
          options.logger.error(
            { err, workerIndex: worker.index },
            "Failed to send worker document email",
          );
          failed.push({
            workerIndex: worker.index,
            workerLabel: worker.label,
            reason: "Error al enviar el correo",
          });
        }
      }

      return c.json({ sent, failed }, 200);
    } catch (error) {
      options.logger.error({ err: error }, "Failed to process worker document batch send");
      return c.json({ error: "Error procesando el envío de documentos." }, 500);
    }
  });
}
