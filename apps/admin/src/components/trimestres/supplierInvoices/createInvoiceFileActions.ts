import { createSignal, type Setter } from "solid-js";
import type { SupplierInvoicesTabProps } from "../SupplierInvoicesTab";
import type { BatchUploadProgress } from "./invoiceFormatting";
import {
  exportGestoriaZipArchive,
  uploadSupplierInvoiceFile,
  uploadSupplierInvoiceFilesBatch,
} from "./invoiceRequests";

interface FileActionParams {
  props: SupplierInvoicesTabProps;
  notifyChanged: () => void;
  setSelectedId: Setter<string | null>;
  setError: Setter<string | null>;
}

async function runSingleInvoiceUpload(
  params: FileActionParams,
  file: File,
  attachToInvoiceId?: string,
): Promise<void> {
  try {
    const created = await uploadSupplierInvoiceFile({
      apiBaseUrl: params.props.apiBaseUrl,
      file,
      defaultDateMs: params.props.fromMs,
      attachToInvoiceId,
    });
    params.setSelectedId(created.id);
    params.notifyChanged();
  } catch (err) {
    params.setError(err instanceof Error ? err.message : "Error al subir el archivo.");
  }
}

async function runBatchInvoiceUpload(
  params: FileActionParams,
  files: File[],
  setUploadProgress: Setter<BatchUploadProgress | null>,
): Promise<void> {
  setUploadProgress({
    current: 0,
    total: files.length,
    succeeded: 0,
    failed: 0,
    done: false,
    failedFiles: [],
  });

  const { created, failedFiles } = await uploadSupplierInvoiceFilesBatch({
    apiBaseUrl: params.props.apiBaseUrl,
    files,
    defaultDateMs: params.props.fromMs,
    onProgress: (prog) => setUploadProgress({ ...prog, done: false, failedFiles: [] }),
  });

  setUploadProgress({
    current: files.length,
    total: files.length,
    succeeded: created.length,
    failed: failedFiles.length,
    done: true,
    failedFiles,
  });

  if (created.length > 0) {
    params.setSelectedId(created[0]!.id);
    params.notifyChanged();
  }
}

export function createInvoiceFileActions(params: FileActionParams) {
  const [uploading, setUploading] = createSignal(false);
  const [uploadProgress, setUploadProgress] = createSignal<BatchUploadProgress | null>(null);
  const [exportingZip, setExportingZip] = createSignal(false);

  const uploadFile = async (file: File, attachToInvoiceId?: string) => {
    if (uploading()) return;
    setUploading(true);
    setUploadProgress(null);
    params.setError(null);
    try {
      await runSingleInvoiceUpload(params, file, attachToInvoiceId);
    } finally {
      setUploading(false);
    }
  };

  const uploadFiles = async (files: File[]) => {
    if (uploading() || files.length === 0) return;
    if (files.length === 1) {
      await uploadFile(files[0]!);
      return;
    }
    setUploading(true);
    params.setError(null);
    try {
      await runBatchInvoiceUpload(params, files, setUploadProgress);
    } finally {
      setUploading(false);
    }
  };

  const exportGestoriaZip = async () => {
    if (exportingZip()) return;
    setExportingZip(true);
    params.setError(null);
    try {
      await exportGestoriaZipArchive({
        apiBaseUrl: params.props.apiBaseUrl,
        fromMs: params.props.fromMs,
        toMs: params.props.toMs,
        quarterKey: params.props.quarterKey,
        periodLabel: params.props.periodLabel,
      });
    } catch (err) {
      params.setError(err instanceof Error ? err.message : "Error al descargar el paquete ZIP.");
    } finally {
      setExportingZip(false);
    }
  };

  return { uploading, uploadProgress, exportingZip, uploadFile, uploadFiles, exportGestoriaZip };
}
