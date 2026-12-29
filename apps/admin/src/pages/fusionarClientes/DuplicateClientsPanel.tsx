import type {
  AdminDuplicateClientGroup,
  AdminDuplicateScanMode,
  AdminMergeClientCandidate,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface DuplicateClientsPanelProps {
  groups: readonly AdminDuplicateClientGroup[] | null;
  activeMode: AdminDuplicateScanMode | null;
  scanningMode: AdminDuplicateScanMode | null;
  onScan: (mode: AdminDuplicateScanMode) => void;
  onPickGroup: (maintain: AdminMergeClientCandidate, merges: AdminMergeClientCandidate[]) => void;
}

const REASON_LABELS: Record<AdminDuplicateClientGroup["reason"], { label: string; cls: string }> = {
  email: { label: "Mismo correo", cls: "border-rose-200 bg-rose-50 text-rose-800" },
  phone: { label: "Mismo teléfono", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  name: { label: "Mismo nombre", cls: "border-sky-200 bg-sky-50 text-sky-800" },
};

function labelOf(c: AdminMergeClientCandidate): string {
  return [c.name, c.surname].filter(Boolean).join(" ") || c.email || c.id;
}

export function DuplicateClientsPanel(props: DuplicateClientsPanelProps) {
  const isScanning = () => props.scanningMode !== null;

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Detector de posibles duplicados</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Encuentra clientes activos con el mismo correo electrónico o amplía la búsqueda por
            teléfono y nombre.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isScanning()}
            onClick={() => props.onScan("all")}
            class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.scanningMode === "all"
              ? "Buscando..."
              : "Buscar también por teléfono y nombre"}
          </button>

          <button
            type="button"
            disabled={isScanning()}
            onClick={() => props.onScan("email_only")}
            class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-900 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.scanningMode === "email_only"
              ? "Buscando duplicados..."
              : "Buscar posibles duplicados"}
          </button>
        </div>
      </div>

      <Show when={props.groups}>
        {(groups) => (
          <div class="mt-3 border-t border-stone-100 pt-3">
            <div class="mb-2 flex items-center justify-between text-[11px] text-stone-500">
              <span>
                Mostrando:{" "}
                <strong class="text-stone-800">
                  {props.activeMode === "email_only"
                    ? "Coincidencias exactas por correo electrónico"
                    : "Coincidencias por correo, teléfono y nombre"}
                </strong>
              </span>
              <span class="tabular-nums">
                {groups().length} {groups().length === 1 ? "grupo" : "grupos"}
              </span>
            </div>

            <Show
              when={groups().length > 0}
              fallback={
                <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  {props.activeMode === "email_only"
                    ? "No se encontraron clientes activos con el mismo correo electrónico."
                    : "No se detectaron clientes activos duplicados por correo, teléfono o nombre."}
                </div>
              }
            >
              <div class="max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/50">
                <For each={groups()}>
                  {(group) => {
                    const badge = REASON_LABELS[group.reason];
                    const first = group.clients[0];
                    const rest = group.clients.slice(1);
                    const totalSessions = group.clients.reduce(
                      (sum, c) => sum + c.activeOnlineSessionsCount,
                      0,
                    );
                    return (
                      <div class="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div class="min-w-0 space-y-0.5">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span
                              class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                            <span class="font-mono text-[11px] font-medium text-stone-700">
                              {group.matchKey}
                            </span>
                            <span class="text-[11px] text-stone-400">
                              ({group.clients.length} fichas)
                            </span>
                            <Show when={totalSessions > 0}>
                              <span class="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                {totalSessions} sesión online activa
                              </span>
                            </Show>
                          </div>
                          <div class="truncate text-xs text-stone-600">
                            {group.clients
                              .map((c) => {
                                const sess = c.activeOnlineSessionsCount > 0 ? " · online" : "";
                                return `${labelOf(c)} (${c.visitsCount}v${sess})`;
                              })
                              .join(" · ")}
                          </div>
                        </div>

                        <Show when={first && rest.length > 0}>
                          <button
                            type="button"
                            onClick={() => props.onPickGroup(first!, rest)}
                            class="shrink-0 cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                          >
                            {group.clients.length > 2
                              ? `Cargar grupo (${group.clients.length}→1)`
                              : "Cargar par"}
                          </button>
                        </Show>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </section>
  );
}
