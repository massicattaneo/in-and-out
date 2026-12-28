import type { SupplierInvoice } from "@in-and-out/domain";

export async function fetchInvoicePdfBlob(
  apiBaseUrl: string,
  invoiceId: string,
): Promise<Blob | null> {
  const res = await fetch(`${apiBaseUrl}/api/admin/finance/supplier-invoices/${invoiceId}/pdf`, {
    credentials: "include",
  });
  return res.ok ? res.blob() : null;
}

const MAX_UPLOAD_RATE_LIMIT_RETRIES = 2;

function resolveRetryAfterMs(response: Response): number {
  const raw = Number(response.headers.get("retry-after"));
  const seconds = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 15) : 2;
  return Math.round(seconds * 1000);
}

function buildInvoiceUploadFormData(params: {
  file: File;
  defaultDateMs: number;
  attachToInvoiceId?: string;
}): FormData {
  const formData = new FormData();
  formData.append("file", params.file);
  if (params.attachToInvoiceId) {
    formData.append("attachToInvoiceId", params.attachToInvoiceId);
  } else {
    formData.append("defaultDateMs", String(params.defaultDateMs));
  }
  return formData;
}

export async function uploadSupplierInvoiceFile(params: {
  apiBaseUrl: string;
  file: File;
  defaultDateMs: number;
  attachToInvoiceId?: string;
}): Promise<SupplierInvoice> {
  const url = `${params.apiBaseUrl}/api/admin/finance/supplier-invoices/upload`;

  for (let attempt = 0; attempt <= MAX_UPLOAD_RATE_LIMIT_RETRIES; attempt += 1) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "include",
      body: buildInvoiceUploadFormData(params),
    });
    if (response.status === 429 && attempt < MAX_UPLOAD_RATE_LIMIT_RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, resolveRetryAfterMs(response)));
      continue;
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "No se pudo subir la factura.");
    }
    return (await response.json()) as SupplierInvoice;
  }

  throw new Error("No se pudo subir la factura.");
}

export interface BatchInvoiceUploadResult {
  created: SupplierInvoice[];
  failedFiles: { name: string; error: string }[];
}

export async function uploadSupplierInvoiceFilesBatch(params: {
  apiBaseUrl: string;
  files: File[];
  defaultDateMs: number;
  onProgress?: (progress: {
    current: number;
    total: number;
    succeeded: number;
    failed: number;
  }) => void;
}): Promise<BatchInvoiceUploadResult> {
  const created: SupplierInvoice[] = [];
  const failedFiles: { name: string; error: string }[] = [];
  const total = params.files.length;

  for (let i = 0; i < total; i += 1) {
    const file = params.files[i]!;
    params.onProgress?.({
      current: i + 1,
      total,
      succeeded: created.length,
      failed: failedFiles.length,
    });
    try {
      const invoice = await uploadSupplierInvoiceFile({
        apiBaseUrl: params.apiBaseUrl,
        file,
        defaultDateMs: params.defaultDateMs,
      });
      created.push(invoice);
    } catch (err) {
      failedFiles.push({
        name: file.name,
        error: err instanceof Error ? err.message : "Error al subir el archivo.",
      });
    }
  }

  return { created, failedFiles };
}

export async function exportGestoriaZipArchive(params: {
  apiBaseUrl: string;
  fromMs: number;
  toMs: number;
  quarterKey?: string;
  periodLabel: string;
}): Promise<void> {
  const response = await fetch(`${params.apiBaseUrl}/api/admin/finance/supplier-invoices/export`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fromMs: params.fromMs,
      toMs: params.toMs,
      quarterKey: params.quarterKey,
      periodLabel: params.periodLabel,
    }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "No se pudo generar el ZIP para la gestoría.");
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const safePeriod = params.periodLabel.replace(/[^a-zA-Z0-9._-]+/g, "-") || "Trimestre";
  link.download = `Trimestre-${safePeriod}-InAndOut.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
