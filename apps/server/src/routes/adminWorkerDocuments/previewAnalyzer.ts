import type { WorkerDoc } from "@in-and-out/domain";
import { extractText } from "unpdf";
import type {
  WorkerDocumentPageRef,
  WorkerDocumentPreviewMatch,
  WorkerDocumentPreviewResponse,
} from "./contracts.js";
import { buildExcerpt, matchWorkerForPageText } from "./workerMatcher.js";

interface AssignFilePagesParams {
  fileIndex: number;
  fileName: string;
  pageTexts: readonly string[];
  workers: readonly WorkerDoc[];
  matchesByWorker: Map<number, WorkerDocumentPreviewMatch>;
  unmatchedPages: WorkerDocumentPageRef[];
}

async function extractPdfPageTexts(file: File): Promise<string[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extracted = await extractText(bytes, { mergePages: false });
  return Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? "")];
}

function recordMatchedPage(
  matchesByWorker: Map<number, WorkerDocumentPreviewMatch>,
  matchedWorker: WorkerDoc,
  pageRef: WorkerDocumentPageRef,
): void {
  const existing = matchesByWorker.get(matchedWorker.index);
  if (existing) {
    existing.pages.push(pageRef);
    return;
  }

  const cleanEmail = matchedWorker.email?.trim() || null;
  matchesByWorker.set(matchedWorker.index, {
    workerId: matchedWorker.id,
    workerIndex: matchedWorker.index,
    workerLabel: matchedWorker.label,
    workerFullName: matchedWorker.fullName,
    email: cleanEmail,
    pages: [pageRef],
    selected: Boolean(cleanEmail),
  });
}

function assignFilePagesToWorkers(params: AssignFilePagesParams): number {
  for (let pageIdx = 0; pageIdx < params.pageTexts.length; pageIdx += 1) {
    const pageText = params.pageTexts[pageIdx] ?? "";
    const pageRef: WorkerDocumentPageRef = {
      fileIndex: params.fileIndex,
      fileName: params.fileName,
      pageNumber: pageIdx + 1,
      excerpt: buildExcerpt(pageText),
    };

    const matchedWorker = matchWorkerForPageText(pageText, params.workers);
    if (!matchedWorker) {
      params.unmatchedPages.push(pageRef);
      continue;
    }

    recordMatchedPage(params.matchesByWorker, matchedWorker, pageRef);
  }

  return params.pageTexts.length;
}

export async function buildWorkerDocumentsPreview(
  files: readonly File[],
  workers: readonly WorkerDoc[],
): Promise<WorkerDocumentPreviewResponse> {
  const matchesByWorker = new Map<number, WorkerDocumentPreviewMatch>();
  const unmatchedPages: WorkerDocumentPageRef[] = [];
  let totalPages = 0;

  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    const file = files[fileIndex];
    if (!file) continue;

    const pageTexts = await extractPdfPageTexts(file);
    totalPages += assignFilePagesToWorkers({
      fileIndex,
      fileName: file.name,
      pageTexts,
      workers,
      matchesByWorker,
      unmatchedPages,
    });
  }

  const matches = Array.from(matchesByWorker.values()).sort(
    (a, b) => a.workerIndex - b.workerIndex,
  );

  return {
    totalFiles: files.length,
    totalPages,
    workers: workers.map((worker) => ({
      workerId: worker.id,
      workerIndex: worker.index,
      workerLabel: worker.label,
      workerFullName: worker.fullName,
      email: worker.email?.trim() || null,
    })),
    matches,
    unmatchedPages,
  };
}
