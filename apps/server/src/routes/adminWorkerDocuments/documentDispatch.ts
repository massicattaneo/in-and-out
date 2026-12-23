import type { getPinoLogger, WorkerDoc } from "@in-and-out/domain";
import { PDFDocument } from "pdf-lib";
import { buildWorkerDocumentEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import type {
  WorkerDocumentBatchSendResult,
  WorkerDocumentFailedEntry,
  WorkerDocumentPageSelection,
  WorkerDocumentSendAssignment,
  WorkerDocumentSentEntry,
} from "./contracts.js";
import { sanitizeFilenameSegment } from "./workerMatcher.js";

export interface DispatchWorkerDocumentBatchParams {
  files: readonly File[];
  workers: readonly WorkerDoc[];
  assignments: readonly WorkerDocumentSendAssignment[];
  subject: string;
  mailer: AuthMailer;
  logger: ReturnType<typeof getPinoLogger>;
}

interface DeliverWorkerAssignmentParams {
  assignment: WorkerDocumentSendAssignment;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  loadedPdfs: readonly PDFDocument[];
  subject: string;
  safeSubjectSlug: string;
  mailer: AuthMailer;
  logger: ReturnType<typeof getPinoLogger>;
}

type AssignmentDeliveryOutcome =
  { ok: true; entry: WorkerDocumentSentEntry } | { ok: false; entry: WorkerDocumentFailedEntry };

async function loadSourcePdfs(files: readonly File[]): Promise<PDFDocument[]> {
  const loadedPdfs: PDFDocument[] = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    loadedPdfs.push(await PDFDocument.load(bytes));
  }
  return loadedPdfs;
}

async function buildWorkerAttachmentPdf(
  loadedPdfs: readonly PDFDocument[],
  pageRefs: readonly WorkerDocumentPageSelection[],
): Promise<{ pdfBytes: Uint8Array; copiedCount: number }> {
  const outPdf = await PDFDocument.create();
  let copiedCount = 0;

  for (const ref of pageRefs) {
    const srcPdf = loadedPdfs[ref.fileIndex];
    const pageIdx = ref.pageNumber - 1;
    if (!srcPdf || pageIdx < 0 || pageIdx >= srcPdf.getPageCount()) continue;

    const [copiedPage] = await outPdf.copyPages(srcPdf, [pageIdx]);
    if (!copiedPage) continue;

    outPdf.addPage(copiedPage);
    copiedCount += 1;
  }

  if (copiedCount === 0) {
    return { pdfBytes: new Uint8Array(), copiedCount: 0 };
  }

  return { pdfBytes: await outPdf.save(), copiedCount };
}

function failedDelivery(
  workerIndex: number,
  workerLabel: string,
  reason: string,
): AssignmentDeliveryOutcome {
  return { ok: false, entry: { workerIndex, workerLabel, reason } };
}

interface SendWorkerAttachmentParams {
  worker: WorkerDoc;
  email: string;
  pages: readonly WorkerDocumentPageSelection[];
  loadedPdfs: readonly PDFDocument[];
  subject: string;
  safeSubjectSlug: string;
  mailer: AuthMailer;
  logger: ReturnType<typeof getPinoLogger>;
}

async function sendWorkerAttachment(
  params: SendWorkerAttachmentParams,
): Promise<AssignmentDeliveryOutcome> {
  const { worker, email } = params;
  try {
    const { pdfBytes, copiedCount } = await buildWorkerAttachmentPdf(
      params.loadedPdfs,
      params.pages,
    );
    if (copiedCount === 0) {
      return failedDelivery(
        worker.index,
        worker.label,
        "No se encontraron páginas válidas para adjuntar",
      );
    }

    const filename = `${params.safeSubjectSlug}-${sanitizeFilenameSegment(worker.label)}.pdf`;
    await params.mailer.sendEmail(
      buildWorkerDocumentEmailMessage({
        email,
        workerName: worker.label,
        subject: params.subject,
        filename,
        pdfBuffer: Buffer.from(pdfBytes),
      }),
    );

    return {
      ok: true,
      entry: {
        workerIndex: worker.index,
        workerLabel: worker.label,
        email,
        pageCount: copiedCount,
      },
    };
  } catch (err) {
    params.logger.error({ err, workerIndex: worker.index }, "Failed to send worker document email");
    return failedDelivery(worker.index, worker.label, "Error al enviar el correo");
  }
}

async function deliverWorkerAssignment(
  params: DeliverWorkerAssignmentParams,
): Promise<AssignmentDeliveryOutcome> {
  const worker = params.workerByIndex.get(params.assignment.workerIndex);
  if (!worker) {
    return failedDelivery(
      params.assignment.workerIndex,
      `Empleado #${params.assignment.workerIndex}`,
      "Empleado no encontrado o inactivo",
    );
  }

  const email = worker.email?.trim() ?? "";
  if (!email) {
    return failedDelivery(worker.index, worker.label, "Sin correo electrónico configurado");
  }

  return sendWorkerAttachment({
    worker,
    email,
    pages: params.assignment.pages,
    loadedPdfs: params.loadedPdfs,
    subject: params.subject,
    safeSubjectSlug: params.safeSubjectSlug,
    mailer: params.mailer,
    logger: params.logger,
  });
}

export async function dispatchWorkerDocumentBatch(
  params: DispatchWorkerDocumentBatchParams,
): Promise<WorkerDocumentBatchSendResult> {
  const workerByIndex = new Map<number, WorkerDoc>(
    params.workers.map((worker) => [worker.index, worker]),
  );
  const loadedPdfs = await loadSourcePdfs(params.files);
  const safeSubjectSlug = sanitizeFilenameSegment(params.subject);

  const sent: WorkerDocumentSentEntry[] = [];
  const failed: WorkerDocumentFailedEntry[] = [];

  for (const assignment of params.assignments) {
    const outcome = await deliverWorkerAssignment({
      assignment,
      workerByIndex,
      loadedPdfs,
      subject: params.subject,
      safeSubjectSlug,
      mailer: params.mailer,
      logger: params.logger,
    });

    if (outcome.ok) {
      sent.push(outcome.entry);
    } else {
      failed.push(outcome.entry);
    }
  }

  return { sent, failed };
}
