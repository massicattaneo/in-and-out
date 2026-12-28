import { Show } from "solid-js";

export interface ReconciliationHeaderActionsProps {
  runningAutoOcr: boolean;
  autoOcrStatus: string | null;
  busy: boolean;
  loading: boolean;
  uploading: boolean;
  uploadStatus?: string | null;
  onRunOcrAndReconcile: () => void;
  onStopAutoOcr: () => void;
  onUploadInvoices: (files: File[]) => void;
}

export function ReconciliationHeaderActions(props: ReconciliationHeaderActionsProps) {
  return (
    <div class="flex flex-wrap items-center gap-1.5">
      <Show
        when={props.runningAutoOcr}
        fallback={
          <button
            type="button"
            disabled={props.busy || props.loading}
            onClick={() => props.onRunOcrAndReconcile()}
            title="Ejecuta OCR en facturas pendientes, vincula automáticamente cruces seguros (1:1, 1:N, N:1) y recalcula BBVA"
            class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            OCR + Conciliar
          </button>
        }
      >
        <button
          type="button"
          onClick={() => props.onStopAutoOcr()}
          class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
        >
          Detener ({props.autoOcrStatus ?? "Procesando..."})
        </button>
      </Show>
      <label
        class={`rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition ${
          props.uploading ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-stone-50"
        }`}
      >
        {props.uploading
          ? (props.uploadStatus ?? "Subiendo facturas...")
          : "+ Subir facturas (OCR)"}
        <input
          type="file"
          multiple
          accept=".pdf,image/jpeg,image/png"
          class="hidden"
          disabled={props.uploading}
          onChange={(e) => {
            const selectedFiles = Array.from(e.currentTarget.files ?? []);
            if (selectedFiles.length > 0) props.onUploadInvoices(selectedFiles);
            e.currentTarget.value = "";
          }}
        />
      </label>
    </div>
  );
}
