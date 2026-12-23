import { stripTrailingSlashes } from "@in-and-out/domain";

export interface PageRef {
  fileIndex: number;
  fileName: string;
  pageNumber: number;
  excerpt: string;
}

export interface WorkerOption {
  workerId: string;
  workerIndex: number;
  workerLabel: string;
  workerFullName: string;
  email: string | null;
}

export interface PreviewMatch extends WorkerOption {
  pages: PageRef[];
  selected: boolean;
}

export interface PreviewResponse {
  totalFiles: number;
  totalPages: number;
  workers: WorkerOption[];
  matches: PreviewMatch[];
  unmatchedPages: PageRef[];
}

export interface SendResult {
  sent: Array<{ workerIndex: number; workerLabel: string; email: string; pageCount: number }>;
  failed: Array<{ workerIndex: number; workerLabel: string; reason: string }>;
}

export interface SendWorkerDocumentsParams {
  apiBaseUrl: string;
  subject: string;
  targets: PreviewMatch[];
  files: File[];
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function filterPdfFiles(incoming: FileList | File[]): File[] {
  return Array.from(incoming).filter(
    (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
  );
}

export function getSelectedMatches(preview: PreviewResponse | null): PreviewMatch[] {
  return (preview?.matches ?? []).filter(
    (match) => match.selected && Boolean(match.email) && match.pages.length > 0,
  );
}

export function toggleMatchSelection(
  preview: PreviewResponse,
  workerIndex: number,
): PreviewResponse {
  return {
    ...preview,
    matches: preview.matches.map((match) =>
      match.workerIndex === workerIndex && match.email
        ? { ...match, selected: !match.selected }
        : match,
    ),
  };
}

export function toggleAllMatchSelections(preview: PreviewResponse): PreviewResponse {
  const selectable = preview.matches.filter((match) => Boolean(match.email));
  const allSelected = selectable.length > 0 && selectable.every((match) => match.selected);
  return {
    ...preview,
    matches: preview.matches.map((match) =>
      match.email ? { ...match, selected: !allSelected } : match,
    ),
  };
}

export function assignUnmatchedPageToWorker(
  preview: PreviewResponse,
  unmatchedIdx: number,
  workerIndex: number,
): PreviewResponse {
  const page = preview.unmatchedPages[unmatchedIdx];
  const targetWorker = preview.workers.find((worker) => worker.workerIndex === workerIndex);
  if (!page || !targetWorker) return preview;

  const remainingUnmatched = preview.unmatchedPages.filter((_, idx) => idx !== unmatchedIdx);
  const existingMatch = preview.matches.find((match) => match.workerIndex === workerIndex);

  const nextMatches = existingMatch
    ? preview.matches.map((match) =>
        match.workerIndex === workerIndex ? { ...match, pages: [...match.pages, page] } : match,
      )
    : [
        ...preview.matches,
        {
          ...targetWorker,
          pages: [page],
          selected: Boolean(targetWorker.email),
        },
      ].sort((a, b) => a.workerIndex - b.workerIndex);

  return {
    ...preview,
    matches: nextMatches,
    unmatchedPages: remainingUnmatched,
  };
}

export async function requestDocumentPreview(
  apiBaseUrl: string,
  files: File[],
): Promise<PreviewResponse> {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  const base = stripTrailingSlashes(apiBaseUrl);
  const res = await fetch(`${base}/api/admin/worker-documents/preview`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const body = (await res.json().catch(() => null)) as PreviewResponse | { error?: string } | null;

  if (!res.ok || !body || !("matches" in body)) {
    throw new Error(
      (body && "error" in body && body.error) || "No se pudo analizar los documentos PDF.",
    );
  }

  return body;
}

export async function sendWorkerDocuments(params: SendWorkerDocumentsParams): Promise<SendResult> {
  const formData = new FormData();
  formData.append("subject", params.subject);
  formData.append(
    "assignments",
    JSON.stringify(
      params.targets.map((match) => ({
        workerIndex: match.workerIndex,
        pages: match.pages.map((page) => ({
          fileIndex: page.fileIndex,
          pageNumber: page.pageNumber,
        })),
      })),
    ),
  );
  for (const file of params.files) {
    formData.append("files", file);
  }

  const base = stripTrailingSlashes(params.apiBaseUrl);
  const res = await fetch(`${base}/api/admin/worker-documents/send`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const body = (await res.json().catch(() => null)) as SendResult | { error?: string } | null;
  if (!res.ok || !body || !("sent" in body)) {
    throw new Error((body && "error" in body && body.error) || "Error al enviar los correos.");
  }

  return body;
}
