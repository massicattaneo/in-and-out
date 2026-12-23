import type { getPinoLogger } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { z } from "zod";
import type { DesktopSessionTokenService } from "../../auth/desktopSessionToken.js";
import type { AuthMailer } from "../../auth/mailer.js";

export const MAX_PDF_FILES = 20;
export const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB per PDF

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

export interface WorkerDocumentPageSelection {
  fileIndex: number;
  pageNumber: number;
}

export interface WorkerDocumentSendAssignment {
  workerIndex: number;
  pages: WorkerDocumentPageSelection[];
}

export interface WorkerDocumentSentEntry {
  workerIndex: number;
  workerLabel: string;
  email: string;
  pageCount: number;
}

export interface WorkerDocumentFailedEntry {
  workerIndex: number;
  workerLabel: string;
  reason: string;
}

export interface WorkerDocumentBatchSendResult {
  sent: WorkerDocumentSentEntry[];
  failed: WorkerDocumentFailedEntry[];
}

export const sendAssignmentsSchema = z.array(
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

export type ParsedSendDocumentsForm =
  | {
      ok: true;
      subject: string;
      assignments: WorkerDocumentSendAssignment[];
      files: File[];
    }
  | {
      ok: false;
      error: string;
    };

export function collectPdfFiles(formData: FormData): File[] {
  const candidates = [...formData.getAll("files"), ...formData.getAll("file")];
  return candidates.filter((entry): entry is File => entry instanceof File);
}

function validateSinglePdfFile(file: File): string | null {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    return `El archivo "${file.name}" no es un PDF válido.`;
  }
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    return `El archivo "${file.name}" supera el límite de 20 MB o está vacío.`;
  }
  return null;
}

export function validatePreviewPdfFiles(files: readonly File[]): string | null {
  if (files.length === 0) {
    return "Sube al menos un archivo PDF.";
  }
  if (files.length > MAX_PDF_FILES) {
    return `Máximo ${MAX_PDF_FILES} archivos PDF por envío.`;
  }
  for (const file of files) {
    const fileError = validateSinglePdfFile(file);
    if (fileError) return fileError;
  }
  return null;
}

function parseAssignmentsJson(rawAssignments: string): WorkerDocumentSendAssignment[] | null {
  try {
    return sendAssignmentsSchema.parse(JSON.parse(rawAssignments));
  } catch {
    return null;
  }
}

export function parseSendDocumentsForm(formData: FormData): ParsedSendDocumentsForm {
  const rawSubject = formData.get("subject");
  const subject = typeof rawSubject === "string" ? rawSubject.trim() : "";
  if (!subject || subject.length > 200) {
    return { ok: false, error: "El título del correo es obligatorio (máx. 200 caracteres)." };
  }

  const rawAssignments = formData.get("assignments");
  if (typeof rawAssignments !== "string") {
    return { ok: false, error: "Faltan las asignaciones de páginas." };
  }

  const assignments = parseAssignmentsJson(rawAssignments);
  if (!assignments) {
    return { ok: false, error: "Formato de asignaciones inválido." };
  }
  if (assignments.length === 0) {
    return { ok: false, error: "Selecciona al menos un empleado para enviar." };
  }

  const files = collectPdfFiles(formData);
  if (files.length === 0) {
    return { ok: false, error: "Faltan los archivos PDF originales." };
  }

  return { ok: true, subject, assignments, files };
}
