import type { AdminApiClient } from "@in-and-out/api-client";
import { createSignal, For, Match, Switch } from "solid-js";
import { WorkersTab } from "../components/empleados/WorkersTab";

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
  const [activeTab, setActiveTab] = createSignal<EmpleadosTabId>("equipo");
  const [focusedWorkerIndex, setFocusedWorkerIndex] = createSignal<number | null>(null);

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
            <div class="rounded-2xl border border-stone-200/90 bg-white p-8 text-center shadow-xs">
              <h2 class="text-sm font-semibold text-stone-900">Vacaciones y Bajas</h2>
              <p class="mt-1 text-xs text-stone-500">
                Próximamente en el siguiente paso: gestión de cuotas y movimientos{" "}
                <code class="rounded bg-stone-100 px-1 py-0.5">workerHolidays</code>, solicitudes y
                calendario
                {focusedWorkerIndex() !== null ? ` (empleado #${focusedWorkerIndex()})` : ""}.
              </p>
            </div>
          </Match>

          <Match when={activeTab() === "horas"}>
            <div class="rounded-2xl border border-stone-200/90 bg-white p-8 text-center shadow-xs">
              <h2 class="text-sm font-semibold text-stone-900">Horas y Rendimiento</h2>
              <p class="mt-1 text-xs text-stone-500">
                Próximamente: contribución por trabajador, rendimiento por centro y Libro Firmas
                PDF.
              </p>
            </div>
          </Match>

          <Match when={activeTab() === "documentos"}>
            <div class="rounded-2xl border border-stone-200/90 bg-white p-8 text-center shadow-xs">
              <h2 class="text-sm font-semibold text-stone-900">Envía Documentos</h2>
              <p class="mt-1 text-xs text-stone-500">
                Próximamente: carga de PDFs con emparejamiento automático y envío de correos.
              </p>
            </div>
          </Match>
        </Switch>
        </div>
      </div>
    </section>
  );
}
