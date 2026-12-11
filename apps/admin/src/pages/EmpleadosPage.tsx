import type { AdminApiClient } from "@in-and-out/api-client";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, For, Match, Switch } from "solid-js";
import { DocumentsTab } from "../components/empleados/DocumentsTab";
import { HolidaysTab } from "../components/empleados/HolidaysTab";
import { WorkersTab } from "../components/empleados/WorkersTab";
import { WorktimeTab } from "../components/empleados/WorktimeTab";

export interface EmpleadosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

type EmpleadosTabId = "equipo" | "vacaciones" | "horas" | "documentos";

const TABS: ReadonlyArray<{ id: EmpleadosTabId; label: string }> = [
  { id: "equipo", label: "Equipo" },
  { id: "vacaciones", label: "Vacaciones y Bajas" },
  { id: "horas", label: "Horas y Rendimiento" },
  { id: "documentos", label: "Envía Documentos" },
];

export function EmpleadosPage(props: EmpleadosPageProps) {
  const [searchParams] = useSearchParams();
  const initialTab = (): EmpleadosTabId => {
    const param = searchParams.tab;
    if (param === "vacaciones" || param === "horas" || param === "documentos") return param;
    return "equipo";
  };

  const [activeTab, setActiveTab] = createSignal<EmpleadosTabId>(initialTab());
  const [focusedWorkerIndex, setFocusedWorkerIndex] = createSignal<number | null>(null);

  createEffect(() => {
    const param = searchParams.tab;
    if (
      param === "equipo" ||
      param === "vacaciones" ||
      param === "horas" ||
      param === "documentos"
    ) {
      setActiveTab(param);
    }
  });

  const handleManageHolidays = (workerIndex: number) => {
    setFocusedWorkerIndex(workerIndex);
    setActiveTab("vacaciones");
  };

  return (
    <section
      aria-label="Empleados"
      class="flex h-full flex-col overflow-y-auto bg-[#eeeeee] p-4 md:p-6 lg:overflow-hidden"
    >
      <div class="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-5">
        <div class="shrink-0 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 class="text-lg font-semibold tracking-tight text-stone-900">Empleados</h1>
              <p class="mt-0.5 text-xs text-stone-500">
                Gestión integral del equipo, vacaciones, horas de trabajo y envío de nóminas.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Secciones de empleados"
              class="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1"
            >
              <For each={TABS}>
                {(tab) => {
                  const selected = () => activeTab() === tab.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selected()}
                      onClick={() => setActiveTab(tab.id)}
                      class={
                        selected()
                          ? "cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-950 shadow-xs transition"
                          : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:text-stone-900"
                      }
                    >
                      {tab.label}
                    </button>
                  );
                }}
              </For>
            </div>
          </div>
        </div>

        <div class="min-h-0 flex-1">
          <Switch>
            <Match when={activeTab() === "equipo"}>
              <WorkersTab
                adminClient={props.adminClient}
                apiBaseUrl={props.apiBaseUrl}
                getBearerToken={props.getBearerToken}
                onManageHolidays={handleManageHolidays}
              />
            </Match>

          <Match when={activeTab() === "vacaciones"}>
            <HolidaysTab
              adminClient={props.adminClient}
              focusedWorkerIndex={focusedWorkerIndex()}
              onClearFocusedWorker={() => setFocusedWorkerIndex(null)}
            />
          </Match>

          <Match when={activeTab() === "horas"}>
            <WorktimeTab
              adminClient={props.adminClient}
              apiBaseUrl={props.apiBaseUrl}
              getBearerToken={props.getBearerToken}
            />
          </Match>

          <Match when={activeTab() === "documentos"}>
            <DocumentsTab
              apiBaseUrl={props.apiBaseUrl}
              getBearerToken={props.getBearerToken}
            />
          </Match>
        </Switch>
        </div>
      </div>
    </section>
  );
}
