import type { WorkerWorktimeItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatHoursValue, formatSpanishCompactDate } from "../../utils/format";
import type { PendingConfirmAction } from "./ConfirmWorktimeModal";

export interface WorktimeConfirmationCardProps {
  pendingWorktimes: WorkerWorktimeItem[];
  recentWorktimes: WorkerWorktimeItem[];
  showRecent: boolean;
  loadingRecent: boolean;
  onSelectConfirmAction: (action: PendingConfirmAction) => void;
  onToggleRecentHistory: () => void;
}

interface RecentWorktimeHistoryProps {
  recentWorktimes: WorkerWorktimeItem[];
  showRecent: boolean;
  loadingRecent: boolean;
  onToggle: () => void;
}

function RecentWorktimeHistory(props: RecentWorktimeHistoryProps) {
  return (
    <div class="mt-3 border-t border-stone-100 pt-3">
      <button
        type="button"
        onClick={() => props.onToggle()}
        aria-expanded={props.showRecent}
        class="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
      >
        <span>Historial reciente</span>
        <span aria-hidden="true" class="text-stone-400">
          {props.showRecent ? "▲" : "▼"}
        </span>
      </button>

      <Show when={props.showRecent}>
        <div class="mt-2 space-y-2">
          <Show
            when={!props.loadingRecent}
            fallback={<p class="py-3 text-center text-xs text-stone-500">Cargando historial...</p>}
          >
            <Show
              when={props.recentWorktimes.length > 0}
              fallback={
                <p class="py-3 text-center text-xs text-stone-500">
                  Aún no hay turnos confirmados recientemente.
                </p>
              }
            >
              <For each={props.recentWorktimes}>
                {(wt) => (
                  <div class="flex items-center justify-between gap-3 rounded-2xl border border-stone-100 bg-stone-50/60 px-3 py-2.5">
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-stone-900">
                        {formatSpanishCompactDate(wt.date)} · {wt.centerLabel}
                      </div>
                      <div class="text-[11px] text-stone-500">
                        {wt.fromLabel} – {wt.toLabel} · {formatHoursValue(wt.durationHours)}
                      </div>
                    </div>
                    <span
                      class={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        wt.status === "worked"
                          ? "bg-[#f2f9ee] text-[#36671b]"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {wt.status === "worked" ? "Trabajado" : "No trabajado"}
                    </span>
                  </div>
                )}
              </For>
            </Show>
          </Show>
        </div>
      </Show>
    </div>
  );
}

export function WorktimeConfirmationCard(props: WorktimeConfirmationCardProps) {
  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
          Confirmación horaria
        </h2>
        <Show when={props.pendingWorktimes.length > 0}>
          <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            {props.pendingWorktimes.length}{" "}
            {props.pendingWorktimes.length === 1 ? "pendiente" : "pendientes"}
          </span>
        </Show>
      </div>

      <Show
        when={props.pendingWorktimes.length > 0}
        fallback={
          <div class="mt-3 rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-4 py-3.5 text-center text-xs font-medium text-[#36671b]">
            ¡Todo al día! No tienes turnos pendientes de confirmar.
          </div>
        }
      >
        <div class="mt-3 space-y-2.5">
          <For each={props.pendingWorktimes}>
            {(wt) => (
              <article class="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="text-sm font-bold text-stone-900">
                      {formatSpanishCompactDate(wt.date)}
                    </div>
                    <div class="mt-0.5 text-xs font-medium text-stone-600">
                      {wt.fromLabel} – {wt.toLabel} · {formatHoursValue(wt.durationHours)}
                    </div>
                  </div>
                  <span class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200/80">
                    <span
                      class="h-2 w-2 rounded-full"
                      style={{ "background-color": wt.centerColor || "#56ab29" }}
                    />
                    {wt.centerLabel}
                  </span>
                </div>

                <div class="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      props.onSelectConfirmAction({ item: wt, targetStatus: "worked" })
                    }
                    class="min-h-[44px] cursor-pointer rounded-xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] active:scale-[0.98]"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      props.onSelectConfirmAction({ item: wt, targetStatus: "not-worked" })
                    }
                    class="min-h-[44px] cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 active:scale-[0.98]"
                  >
                    No he trabajado
                  </button>
                </div>
              </article>
            )}
          </For>
        </div>
      </Show>

      <RecentWorktimeHistory
        recentWorktimes={props.recentWorktimes}
        showRecent={props.showRecent}
        loadingRecent={props.loadingRecent}
        onToggle={props.onToggleRecentHistory}
      />
    </div>
  );
}
