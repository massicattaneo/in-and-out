import { createSignal, onCleanup, onMount, Show } from "solid-js";

export interface ReconciliationHeaderActionsProps {
  showCsvImport: boolean;
  syncingEmails: boolean;
  recalculatingRules: boolean;
  uploading: boolean;
  uploadStatus: string | null;
  exportingZip: boolean;
  runningBatchAi: boolean;
  batchAiStatus: string | null;
  pendingAiCount: number;
  pendingBbvaCount: number;
  busy: boolean;
  loading: boolean;
  onToggleCsvImport: () => void;
  onSyncEmails: () => void;
  onRecalculateRules: () => void;
  onUploadInvoices: (files: File[]) => void;
  onAutoReconcile: () => void;
  onOpenAudit: () => void;
  onOpenRequestInvoices: () => void;
  onExportGestoriaZip: () => void;
  onRunPendingAi: () => void;
  onStopBatchAi: () => void;
}

function OverflowActionsMenu(props: {
  syncingEmails: boolean;
  recalculatingRules: boolean;
  uploading: boolean;
  exportingZip: boolean;
  onSyncEmails: () => void;
  onRecalculateRules: () => void;
  onUploadInvoices: (files: File[]) => void;
  onOpenAudit: () => void;
  onExportGestoriaZip: () => void;
}) {
  const [menuOpen, setMenuOpen] = createSignal(false);
  let menuContainerRef: HTMLDivElement | undefined;
  let fileInputRef: HTMLInputElement | undefined;

  onMount(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (menuOpen() && menuContainerRef && !menuContainerRef.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menuOpen()) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    });
  });

  return (
    <>
      <input
        ref={fileInputRef}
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

      <div ref={menuContainerRef} class="relative">
        <button
          type="button"
          aria-label="Más acciones"
          aria-haspopup="menu"
          aria-expanded={menuOpen()}
          onClick={() => setMenuOpen((v) => !v)}
          class="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-50 hover:text-stone-950"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="12" cy="19" r="1.8" />
          </svg>
        </button>

        <Show when={menuOpen()}>
          <div
            role="menu"
            class="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              disabled={props.syncingEmails}
              onClick={() => {
                setMenuOpen(false);
                props.onSyncEmails();
              }}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
            >
              <span>{props.syncingEmails ? "Sincronizando..." : "Sincronizar emails"}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={props.uploading}
              onClick={() => {
                setMenuOpen(false);
                fileInputRef?.click();
              }}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
            >
              <span>+ Subir facturas</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={props.recalculatingRules}
              onClick={() => {
                setMenuOpen(false);
                props.onRecalculateRules();
              }}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
            >
              <span>{props.recalculatingRules ? "Recalculando..." : "Recalcular reglas"}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                props.onOpenAudit();
              }}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              <span>Informe IA (anual)</span>
            </button>
            <div class="my-1 border-t border-stone-100" />
            <button
              type="button"
              role="menuitem"
              disabled={props.exportingZip}
              onClick={() => {
                setMenuOpen(false);
                props.onExportGestoriaZip();
              }}
              class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-stone-800 transition hover:bg-stone-100 disabled:opacity-50"
            >
              <span>{props.exportingZip ? "Generando ZIP..." : "ZIP gestoría"}</span>
            </button>
          </div>
        </Show>
      </div>
    </>
  );
}

export function ReconciliationHeaderActions(props: ReconciliationHeaderActionsProps) {
  const activeProgressText = () => {
    if (props.uploading) return props.uploadStatus ?? "Subiendo facturas...";
    if (props.syncingEmails) return "Sincronizando emails...";
    if (props.recalculatingRules) return "Recalculando reglas...";
    if (props.exportingZip) return "Generando ZIP...";
    return null;
  };

  return (
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => props.onToggleCsvImport()}
        class={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
          props.showCsvImport
            ? "border-[#56ab29] bg-[#56ab29]/10 text-[#3d7c1c]"
            : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
        }`}
      >
        {props.showCsvImport ? "Cerrar CSV" : "Importar BBVA"}
      </button>

      <button
        type="button"
        disabled={props.busy || props.loading}
        title="Elimina facturas duplicadas y vuelve a conciliar automáticamente"
        onClick={() => props.onAutoReconcile()}
        class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {props.busy ? "Conciliando..." : "Conciliar"}
      </button>

      <Show when={props.runningBatchAi}>
        <button
          type="button"
          onClick={() => props.onStopBatchAi()}
          class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          Detener ({props.batchAiStatus ?? "IA..."})
        </button>
      </Show>

      <Show when={!props.runningBatchAi && props.pendingAiCount > 0}>
        <button
          type="button"
          disabled={props.loading}
          onClick={() => props.onRunPendingAi()}
          class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
        >
          Leer con IA ({props.pendingAiCount})
        </button>
      </Show>

      <Show when={props.pendingBbvaCount > 0}>
        <button
          type="button"
          disabled={props.loading}
          onClick={() => props.onOpenRequestInvoices()}
          class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
        >
          Pedir facturas ({props.pendingBbvaCount})
        </button>
      </Show>

      <Show when={activeProgressText()}>
        {(text) => (
          <span class="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-600">
            {text()}
          </span>
        )}
      </Show>

      <OverflowActionsMenu
        syncingEmails={props.syncingEmails}
        recalculatingRules={props.recalculatingRules}
        uploading={props.uploading}
        exportingZip={props.exportingZip}
        onSyncEmails={props.onSyncEmails}
        onRecalculateRules={props.onRecalculateRules}
        onUploadInvoices={props.onUploadInvoices}
        onOpenAudit={props.onOpenAudit}
        onExportGestoriaZip={props.onExportGestoriaZip}
      />
    </div>
  );
}
