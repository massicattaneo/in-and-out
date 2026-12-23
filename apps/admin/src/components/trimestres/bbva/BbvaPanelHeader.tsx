import { Show } from "solid-js";
import type { BbvaPanelViewMode } from "./bbvaEntryFilters";

export interface BbvaPanelHeaderProps {
  viewMode: BbvaPanelViewMode;
  onViewModeChange: (mode: BbvaPanelViewMode) => void;
  hasEntries: boolean;
  reclassifying: boolean;
  runningAutoOcr: boolean;
  autoOcrStatus: string | null;
  exporting: boolean;
  reclassifyNotice: string | null;
  alertError: string | null;
  onReclassify: () => void;
  onRunOcrAndReconcile: () => void;
  onCancelAutoOcr: () => void;
  onOpenRulesModal: () => void;
  onExportXlsx: () => void;
}

export function BbvaPanelHeader(props: BbvaPanelHeaderProps) {
  return (
    <>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base font-semibold text-stone-900">
              {props.viewMode === "iva"
                ? "Gastos BBVA y clasificación IVA"
                : "Gastos BBVA por tipo y proveedor"}
            </h2>
            <div
              class="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
              role="group"
              aria-label="Modo de clasificación BBVA"
            >
              <button
                type="button"
                aria-pressed={props.viewMode === "iva"}
                onClick={() => props.onViewModeChange("iva")}
                class={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  props.viewMode === "iva"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Vista IVA
              </button>
              <button
                type="button"
                aria-pressed={props.viewMode === "gastos"}
                onClick={() => props.onViewModeChange("gastos")}
                class={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  props.viewMode === "gastos"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Vista Gastos
              </button>
            </div>
          </div>
          <p class="mt-0.5 text-xs text-stone-500">
            {props.viewMode === "iva"
              ? "Marca los gastos conciliados o haz clic en el perfil IVA para ajustar tipo, retención o cuota exacta."
              : "Clasifica cada gasto por categoría y proveedor para saber exactamente dónde va el dinero."}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={props.reclassifying || props.runningAutoOcr || !props.hasEntries}
            onClick={() => props.onReclassify()}
            title="Re-ejecuta el detector automático (nóminas de empleadas, domiciliaciones, impuestos...) sobre el periodo seleccionado"
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {props.reclassifying ? "Recalculando..." : "Recalcular"}
          </button>
          <Show
            when={props.runningAutoOcr}
            fallback={
              <button
                type="button"
                disabled={props.reclassifying || !props.hasEntries}
                onClick={() => props.onRunOcrAndReconcile()}
                title="Ejecuta OCR en facturas pendientes, vincula automáticamente cruces seguros (1:1, 1:N, N:1) y recalcula BBVA"
                class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                OCR + Conciliar
              </button>
            }
          >
            <button
              type="button"
              onClick={() => props.onCancelAutoOcr()}
              class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              Detener ({props.autoOcrStatus ?? "Procesando..."})
            </button>
          </Show>
          <button
            type="button"
            onClick={() => props.onOpenRulesModal()}
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
          >
            Reglas IVA
          </button>
          <button
            type="button"
            disabled={props.exporting || !props.hasEntries}
            onClick={() => props.onExportXlsx()}
            class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {props.exporting ? "Generando XLSX..." : "Descargar XLSX"}
          </button>
        </div>
      </div>

      <Show when={props.reclassifyNotice}>
        {(msg) => (
          <p
            role="status"
            class="mt-3 rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-3 py-2 text-xs font-medium text-[#3d7c1c]"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={props.alertError}>
        {(msg) => (
          <p
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>
    </>
  );
}
