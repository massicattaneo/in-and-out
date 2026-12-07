import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientDetail } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { ClientFormModal } from "./ClientFormModal";

function formatPhone(raw: string): string {
  return raw.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

const compactSpanishDateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatCompactDate(timestampMs: number | null): string {
  if (!timestampMs) return "—";
  return compactSpanishDateFormatter.format(new Date(timestampMs));
}

export interface ClientDetailPanelProps {
  clientId: string;
  desktopClient: DesktopApiClient;
  onBack: () => void;
  onClientUpdated?: (updated: DesktopClientDetail) => void;
}

export function ClientDetailPanel(props: ClientDetailPanelProps) {
  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [editOpen, setEditOpen] = createSignal(false);

  let requestSeq = 0;

  const loadClient = async (id: string) => {
    const seq = ++requestSeq;
    setLoading(true);
    setError(null);
    try {
      const detail = await props.desktopClient.clients.byId.query({ id });
      if (seq !== requestSeq) return;
      setClient(detail);
    } catch (err) {
      if (seq !== requestSeq) return;
      setClient(null);
      setError(err instanceof Error ? err.message : "No se pudo cargar la ficha del cliente");
    } finally {
      if (seq === requestSeq) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    setEditOpen(false);
    void loadClient(props.clientId);
  });

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => props.onBack()}
          class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
        >
          <span aria-hidden="true">←</span>
          <span>Citas de hoy</span>
        </button>

        <div class="flex items-center gap-2">
          <Show when={client()?.inactive}>
            <span class="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
              Cliente eliminado
            </span>
          </Show>
          <Show when={client()}>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-3.5 w-3.5 text-stone-500"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
              </svg>
              <span>Editar</span>
            </button>
          </Show>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <Show
          when={!loading()}
          fallback={
            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-xs text-stone-500 shadow-xs">
              Cargando ficha del cliente...
            </div>
          }
        >
          <Show when={error()}>
            {(err) => (
              <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                <div class="flex items-center justify-between gap-3">
                  <span>{err()}</span>
                  <button
                    type="button"
                    onClick={() => void loadClient(props.clientId)}
                    class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            )}
          </Show>

          <Show when={client()}>
            {(detail) => (
              <section
                aria-label="Información básica del cliente"
                class={`rounded-xl border px-4 py-3 shadow-xs ${
                  detail().inactive
                    ? "border-stone-300 bg-stone-200/80"
                    : "border-stone-200/80 bg-white"
                }`}
              >
                <div class="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h1 class="text-base font-semibold text-stone-900 capitalize">
                        {detail().name.toLowerCase()} {detail().surname.toLowerCase()}
                      </h1>
                      <span
                        class={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          detail().wantsNewsletter
                            ? "bg-[#d3edc4] text-[#36671b]"
                            : "bg-stone-100 text-stone-500"
                        }`}
                      >
                        {detail().wantsNewsletter ? "Newsletter: Sí" : "Newsletter: No"}
                      </span>
                    </div>

                    <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-700">
                      <span class="inline-flex items-center gap-1 font-medium text-stone-900 tabular-nums">
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                          class="h-3.5 w-3.5 text-stone-400"
                        >
                          <path
                            fill-rule="evenodd"
                            d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 15.352V16.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z"
                            clip-rule="evenodd"
                          />
                        </svg>
                        {detail().tel ? formatPhone(detail().tel) : "Sin teléfono"}
                      </span>

                      <span class="inline-flex min-w-0 items-center gap-1">
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                          class="h-3.5 w-3.5 shrink-0 text-stone-400"
                        >
                          <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
                          <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
                        </svg>
                        <Show
                          when={detail().email}
                          fallback={<span class="text-stone-400">Sin email</span>}
                        >
                          <a
                            href={`mailto:${detail().email}`}
                            class="truncate font-medium text-[#36671b] underline-offset-2 hover:underline"
                          >
                            {detail().email}
                          </a>
                        </Show>
                      </span>
                    </div>
                  </div>

                  <Show when={detail().notes && !detail().inactive}>
                    <div class="max-h-16 w-full shrink-0 overflow-y-auto rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] leading-snug text-amber-950 lg:w-64">
                      <span class="font-semibold tracking-wider text-amber-900 uppercase">
                        Notas:{" "}
                      </span>
                      <span class="whitespace-pre-wrap">{detail().notes}</span>
                    </div>
                  </Show>
                </div>

                <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-stone-100 pt-2 text-[11px] text-stone-500">
                  <span>
                    <strong class="font-medium text-stone-600">Alta:</strong> {detail().user || "—"}{" "}
                    · {formatCompactDate(detail().created)}
                  </span>
                  <Show when={detail().lastVisited}>
                    <span>
                      <strong class="font-medium text-stone-600">Última visita:</strong>{" "}
                      {detail().lastVisitedCenterLabel ?? "—"},{" "}
                      {formatCompactDate(detail().lastVisited)}
                    </span>
                  </Show>
                  <Show when={detail().lastActionOnline}>
                    <span>
                      <strong class="font-medium text-stone-600">Acceso online:</strong>{" "}
                      {formatCompactDate(detail().lastActionOnline)}
                    </span>
                  </Show>
                </div>
              </section>
            )}
          </Show>
        </Show>
      </div>

      <ClientFormModal
        open={editOpen()}
        mode="edit"
        client={client()}
        desktopClient={props.desktopClient}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setClient(updated);
          setEditOpen(false);
          props.onClientUpdated?.(updated);
        }}
      />
    </div>
  );
}
