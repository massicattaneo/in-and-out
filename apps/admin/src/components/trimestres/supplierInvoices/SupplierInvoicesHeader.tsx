import type {
  AdminEmailSyncStatusResponse,
  AdminSyncEmailInvoicesResponse,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { BatchAiProgress } from "./invoiceFormatting";

export interface SupplierInvoicesHeaderProps {
  syncStatus: AdminEmailSyncStatusResponse | null;
  syncSummary: AdminSyncEmailInvoicesResponse | null;
  batchAiProgress: BatchAiProgress | null;
  error: string | null;
  syncing: boolean;
  uploading: boolean;
  exportingZip: boolean;
  extractingAiId: string | null;
  pendingWithPdfCount: number;
  onSyncEmails: () => void;
  onBatchExtractAi: () => void;
  onStopBatchAi: () => void;
  onUploadFile: (file: File) => void;
  onExportGestoriaZip: () => void;
}

function SupplierInvoicesStatusBanners(props: {
  syncStatus: AdminEmailSyncStatusResponse | null;
  syncSummary: AdminSyncEmailInvoicesResponse | null;
  batchAiProgress: BatchAiProgress | null;
  error: string | null;
}) {
  return (
    <>
      <Show when={props.syncStatus}>
        {(status) => (
          <div class="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-[11px]">
            <For each={status().mailboxes}>
              {(mb) => (
                <span
                  class={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ${
                    mb.configured
                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                      : "bg-stone-200/70 text-stone-600"
                  }`}
                >
                  <span
                    class={`h-1.5 w-1.5 rounded-full ${mb.configured ? "bg-emerald-500" : "bg-stone-400"}`}
                  />
                  {mb.mailbox}@ {mb.configured ? "conectada" : "no configurada"}
                </span>
              )}
            </For>
            <Show when={status().aiFallbackEnabled}>
              <span class="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-indigo-200">
                OCR IA activo
              </span>
            </Show>
          </div>
        )}
      </Show>

      <Show when={props.syncSummary}>
        {(summary) => (
          <div class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <p class="font-semibold">
              Sincronización completada: {summary().totalImported} importadas ·{" "}
              {summary().totalScanned} escaneadas · {summary().totalSkippedDuplicate} duplicadas ·{" "}
              {summary().totalDiscardedNoise} ruido descartado.
            </p>
            <For each={summary().runs.filter((r) => Boolean(r.error))}>
              {(r) => (
                <p class="mt-1 text-[11px] text-amber-800">
                  {r.mailbox}@: {r.error}
                </p>
              )}
            </For>
          </div>
        )}
      </Show>

      <Show when={props.batchAiProgress}>
        {(prog) => (
          <div
            class={`rounded-xl border px-3 py-2 text-xs ${
              prog().done
                ? "border-indigo-200 bg-indigo-50 text-indigo-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <Show
              when={prog().done}
              fallback={
                <p class="font-semibold">
                  Procesando facturas pendientes con IA: {prog().current} de {prog().total} (
                  {prog().succeeded} leídas{prog().failed > 0 ? ` · ${prog().failed} errores` : ""}
                  )...
                </p>
              }
            >
              <p class="font-semibold">
                {prog().cancelled ? "Proceso IA detenido: " : "Lectura con IA completada: "}
                {prog().succeeded} de {prog().total} facturas actualizadas
                {prog().failed > 0 ? ` · ${prog().failed} con error` : ""}.
              </p>
            </Show>
          </div>
        )}
      </Show>

      <Show when={props.error}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>
    </>
  );
}

export function SupplierInvoicesHeader(props: SupplierInvoicesHeaderProps) {
  return (
    <>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-stone-900">Facturas recibidas (Email)</h2>
          <p class="text-[11px] text-stone-500">
            Extrae PDFs de facturas@ y info@, verifica IVA y vincula con BBVA.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={props.syncing}
            onClick={() => props.onSyncEmails()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.syncing ? "Sincronizando..." : "Sincronizar correos"}
          </button>

          <Show
            when={props.batchAiProgress && !props.batchAiProgress.done}
            fallback={
              <button
                type="button"
                disabled={
                  Boolean(props.extractingAiId) ||
                  props.pendingWithPdfCount === 0 ||
                  props.syncStatus?.aiAvailable === false
                }
                title={
                  props.syncStatus?.aiAvailable === false
                    ? "Configura Ollama o GEMINI_API_KEY para activar la lectura con IA"
                    : `Procesar en secuencia ${props.pendingWithPdfCount} facturas pendientes con PDF`
                }
                onClick={() => props.onBatchExtractAi()}
                class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Leer pendientes con IA ({props.pendingWithPdfCount})
              </button>
            }
          >
            <button
              type="button"
              onClick={() => props.onStopBatchAi()}
              class="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              Detener IA ({props.batchAiProgress!.current}/{props.batchAiProgress!.total})
            </button>
          </Show>

          <label class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50">
            {props.uploading ? "Subiendo..." : "Subir factura"}
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png"
              class="hidden"
              disabled={props.uploading}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                if (file) props.onUploadFile(file);
                e.currentTarget.value = "";
              }}
            />
          </label>

          <button
            type="button"
            disabled={props.exportingZip}
            onClick={() => props.onExportGestoriaZip()}
            class="cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.exportingZip ? "Generando ZIP..." : "Paquete gestoría (ZIP)"}
          </button>
        </div>
      </div>

      <SupplierInvoicesStatusBanners
        syncStatus={props.syncStatus}
        syncSummary={props.syncSummary}
        batchAiProgress={props.batchAiProgress}
        error={props.error}
      />
    </>
  );
}
