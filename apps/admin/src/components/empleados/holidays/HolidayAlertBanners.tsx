import type { AdminClosureItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatIsoToEs, type HolidayFeedback } from "./holidayBalanceFormat";

export interface HolidayFeedbackBannerProps {
  feedback: HolidayFeedback | null;
}

export function HolidayFeedbackBanner(props: HolidayFeedbackBannerProps) {
  return (
    <Show when={props.feedback}>
      {(msg) => (
        <div
          role="status"
          class={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            msg().type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {msg().text}
        </div>
      )}
    </Show>
  );
}

export interface LegacyQuotaImportBannerProps {
  year: number;
  busy: boolean;
  onImport: () => void;
}

export function LegacyQuotaImportBanner(props: LegacyQuotaImportBannerProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3">
      <div>
        <p class="text-xs font-semibold text-sky-950">No hay cuotas configuradas en {props.year}</p>
        <p class="mt-0.5 text-[11px] text-sky-800">
          Se detectaron cuotas legacy en el perfil de los empleados. Puedes importarlas una sola vez
          al libro de vacaciones.
        </p>
      </div>
      <button
        type="button"
        disabled={props.busy}
        onClick={() => props.onImport()}
        class="cursor-pointer rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50"
      >
        Importar cuotas legacy
      </button>
    </div>
  );
}

export interface PendingHolidayRequestsBannerProps {
  requests: AdminClosureItem[];
  onApprove: (closure: AdminClosureItem) => void;
  onReject: (closure: AdminClosureItem) => void;
}

export function PendingHolidayRequestsBanner(props: PendingHolidayRequestsBannerProps) {
  return (
    <Show when={props.requests.length > 0}>
      <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-semibold tracking-wide text-amber-900 uppercase">
            Pendientes de aprobar ({props.requests.length})
          </h2>
        </div>
        <div class="mt-3 divide-y divide-amber-200/70">
          <For each={props.requests}>
            {(req) => (
              <div class="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div class="text-xs">
                  <span class="font-semibold text-stone-900">
                    {req.workerLabel ?? `Empleado #${req.workerIndex}`}
                  </span>
                  <span class="mx-2 text-stone-400">·</span>
                  <span class="text-stone-700">
                    {formatIsoToEs(req.fromDate)} – {formatIsoToEs(req.toDate)}
                  </span>
                  <span class="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                    {req.daysCount} d. naturales
                  </span>
                  <Show when={req.description && req.description !== req.workerLabel}>
                    <span class="ml-2 text-stone-500">({req.description})</span>
                  </Show>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => props.onApprove(req)}
                    class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-xs font-semibold text-white hover:bg-[#499522]"
                  >
                    Aprobar
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onReject(req)}
                    class="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
