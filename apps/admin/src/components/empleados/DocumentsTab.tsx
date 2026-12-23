import { createMemo, createSignal, Show } from "solid-js";
import { DocumentMatchesTable } from "./documents/DocumentMatchesTable";
import { DocumentSendResultBanner } from "./documents/DocumentSendResultBanner";
import { DocumentUploadCard } from "./documents/DocumentUploadCard";
import { UnmatchedPagesCard } from "./documents/UnmatchedPagesCard";
import {
  assignUnmatchedPageToWorker,
  filterPdfFiles,
  getSelectedMatches,
  requestDocumentPreview,
  sendWorkerDocuments,
  toggleAllMatchSelections,
  toggleMatchSelection,
  type PreviewResponse,
  type SendResult,
} from "./documents/workerDocumentBatch";

export interface DocumentsTabProps {
  apiBaseUrl: string;
}

export function DocumentsTab(props: DocumentsTabProps) {
  const [subject, setSubject] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [loadingPreview, setLoadingPreview] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [preview, setPreview] = createSignal<PreviewResponse | null>(null);
  const [sendResult, setSendResult] = createSignal<SendResult | null>(null);

  const selectedMatches = createMemo(() => getSelectedMatches(preview()));

  const addFiles = (incoming: FileList | File[]) => {
    setError(null);
    setSendResult(null);
    const pdfs = filterPdfFiles(incoming);
    if (pdfs.length === 0) {
      setError("Selecciona únicamente archivos PDF.");
      return;
    }
    setFiles((prev) => [...prev, ...pdfs]);
    setPreview(null);
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setPreview(null);
    setSendResult(null);
  };

  const handleReset = () => {
    setFiles([]);
    setPreview(null);
    setSendResult(null);
    setError(null);
  };

  const handlePreview = async () => {
    setError(null);
    setSendResult(null);
    if (files().length === 0) {
      setError("Sube al menos un archivo PDF para ver el avance.");
      return;
    }

    setLoadingPreview(true);
    try {
      setPreview(await requestDocumentPreview(props.apiBaseUrl, files()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error analizando los PDF.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const toggleWorkerSelected = (workerIndex: number) => {
    setPreview((prev) => (prev ? toggleMatchSelection(prev, workerIndex) : prev));
  };

  const toggleAllSelected = () => {
    setPreview((prev) => (prev ? toggleAllMatchSelections(prev) : prev));
  };

  const assignUnmatchedPage = (unmatchedIdx: number, workerIndexStr: string) => {
    const workerIndex = Number(workerIndexStr);
    if (!Number.isInteger(workerIndex)) return;
    setPreview((prev) =>
      prev ? assignUnmatchedPageToWorker(prev, unmatchedIdx, workerIndex) : prev,
    );
  };

  const handleSend = async () => {
    setError(null);
    const trimmedSubject = subject().trim();
    if (!trimmedSubject) {
      setError("Introduce el título del correo antes de enviar.");
      return;
    }

    const targets = selectedMatches();
    if (targets.length === 0) {
      setError("Selecciona al menos una empleada con correo configurado.");
      return;
    }

    setSending(true);
    try {
      setSendResult(
        await sendWorkerDocuments({
          apiBaseUrl: props.apiBaseUrl,
          subject: trimmedSubject,
          targets,
          files: files(),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error enviando los documentos.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      <DocumentUploadCard
        subject={subject()}
        files={files()}
        hasPreview={preview() !== null}
        loadingPreview={loadingPreview()}
        onSubjectChange={setSubject}
        onAddFiles={addFiles}
        onRemoveFile={removeFile}
        onReset={handleReset}
        onPreview={() => void handlePreview()}
      />

      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
          >
            {msg()}
          </div>
        )}
      </Show>

      <Show when={sendResult()}>{(res) => <DocumentSendResultBanner result={res()} />}</Show>

      <Show when={preview()}>
        {(data) => (
          <div class="space-y-4">
            <UnmatchedPagesCard
              unmatchedPages={data().unmatchedPages}
              workers={data().workers}
              onAssignPage={assignUnmatchedPage}
            />
            <DocumentMatchesTable
              preview={data()}
              selectedCount={selectedMatches().length}
              canSend={selectedMatches().length > 0 && Boolean(subject().trim())}
              sending={sending()}
              onToggleAll={toggleAllSelected}
              onToggleWorker={toggleWorkerSelected}
              onSend={() => void handleSend()}
            />
          </div>
        )}
      </Show>
    </div>
  );
}
