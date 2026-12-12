import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientDetail, DesktopTodayBookingsResponse } from "@in-and-out/domain";
import { useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { ClientDetailPanel } from "./ClientDetailPanel";
import { ClientSearchRail } from "./ClientSearchRail";

export interface ClientsPageProps {
  desktopClient: DesktopApiClient;
  isWorker?: boolean;
}

export function ClientsPage(props: ClientsPageProps) {
  const params = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams<{ q?: string }>();
  const navigate = useNavigate();

  const searchQuery = () => {
    const raw = searchParams.q;
    return typeof raw === "string" ? raw : "";
  };

  const buildQuerySuffix = () => {
    const q = searchQuery();
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [todayData, setTodayData] = createSignal<DesktopTodayBookingsResponse>({
    centers: [],
    bookings: [],
  });
  const [loadingBookings, setLoadingBookings] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [nowMs, setNowMs] = createSignal(Date.now());
  const [reloadTrigger, setReloadTrigger] = createSignal(0);
  const [lastUpdatedClient, setLastUpdatedClient] = createSignal<DesktopClientDetail | null>(null);

  const selectedClientId = () => params.id ?? null;

  const loadBookings = async () => {
    setLoadingBookings(true);
    setError(null);
    try {
      const todayBookings = await props.desktopClient.bookings.today.query();
      setTodayData(todayBookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las citas de hoy");
    } finally {
      setLoadingBookings(false);
    }
  };

  const loadAll = async () => {
    setReloadTrigger((n) => n + 1);
    await loadBookings();
  };

  onMount(() => {
    void loadBookings();
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    onCleanup(() => {
      clearInterval(timer);
    });
  });

  const openClientDetail = (id: string) => {
    navigate(`/clientes/${encodeURIComponent(id)}${buildQuerySuffix()}`);
  };

  const handleClientUpdated = (updated: DesktopClientDetail) => {
    setLastUpdatedClient(updated);
    if (updated.inactive) {
      setReloadTrigger((n) => n + 1);
    }
    setTodayData((prev) => ({
      ...prev,
      bookings: prev.bookings.map((booking) =>
        booking.clientId === updated.id
          ? {
              ...booking,
              clientName: updated.name,
              clientSurname: updated.surname,
              clientTel: updated.tel,
            }
          : booking,
      ),
    }));
  };

  const centerTitles = createMemo(() =>
    todayData()
      .centers.map((c) => c.label.toUpperCase())
      .join(", "),
  );

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      <ClientSearchRail
        desktopClient={props.desktopClient}
        selectedClientId={selectedClientId()}
        updatedClient={lastUpdatedClient()}
        reloadTrigger={reloadTrigger()}
        autoFocusSearch
        searchQuery={searchQuery()}
        onSearchChange={(value) => setSearchParams({ q: value || undefined }, { replace: true })}
        onError={(msg) => setError(msg)}
        onClientSelect={(client) => openClientDetail(client.id)}
      />

      {/* Right panel: client basic detail (/clientes/:id) or today's bookings (/clientes) */}
      <section aria-label="Citas de hoy" class="flex min-h-0 min-w-0 flex-1 flex-col p-3.5">
        <Show when={error()}>
          {(err) => (
            <div class="mb-2.5 flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void loadAll()}
                class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={selectedClientId()}
          fallback={
            <>
              <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h1 class="text-sm font-semibold tracking-wide text-stone-900 uppercase">
                  CLIENTES CON CITAS HOY en {centerTitles() || "..."}:
                </h1>
                <span class="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                  {todayData().bookings.length}{" "}
                  {todayData().bookings.length === 1 ? "cita" : "citas"}
                </span>
              </div>

              <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-2 shadow-xs">
                <Show
                  when={!loadingBookings()}
                  fallback={
                    <div class="flex h-full items-center justify-center text-sm text-stone-500">
                      Cargando citas de hoy...
                    </div>
                  }
                >
                  <Show
                    when={todayData().bookings.length > 0}
                    fallback={
                      <div class="flex h-full flex-col items-center justify-center gap-1.5 text-center text-stone-500">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          aria-hidden="true"
                          class="h-7 w-7 text-stone-300"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
                          />
                        </svg>
                        <p class="text-sm font-medium text-stone-600">
                          No hay citas pendientes para hoy.
                        </p>
                      </div>
                    }
                  >
                    <div class="space-y-1.5">
                      <For each={todayData().bookings}>
                        {(booking) => {
                          const isNow = () => nowMs() >= booking.start && nowMs() <= booking.end;
                          return (
                            <div
                              class={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition ${
                                isNow()
                                  ? "border-dashed border-stone-900 shadow-xs"
                                  : "border-stone-200/50 hover:border-stone-300"
                              }`}
                              style={{ "background-color": `${booking.centerColor}38` }}
                            >
                              <button
                                type="button"
                                aria-label={`Editar cita ${booking.clientName}`.trim()}
                                onClick={() =>
                                  navigate(
                                    `/citas/${encodeURIComponent(booking.workerId)}/${encodeURIComponent(booking.id)}`,
                                  )
                                }
                                class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  class="h-4 w-4"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
                                </svg>
                              </button>

                              <div class="flex w-6 shrink-0 items-center justify-center">
                                <Show when={booking.clientId}>
                                  <button
                                    type="button"
                                    aria-label={`Ver ficha de ${booking.clientName}`.trim()}
                                    onClick={() => {
                                      if (booking.clientId) openClientDetail(booking.clientId);
                                    }}
                                    class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900"
                                  >
                                    <svg
                                      viewBox="0 0 24 24"
                                      class="h-4 w-4"
                                      fill="currentColor"
                                      aria-hidden="true"
                                    >
                                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z" />
                                    </svg>
                                  </button>
                                </Show>
                              </div>

                              <span
                                class={`h-4 w-4 shrink-0 rounded-md ring-1 ring-black/10 process-color-${booking.processId}`}
                                aria-hidden="true"
                              />

                              <span class="w-24 shrink-0 text-[13px] font-medium text-stone-900 tabular-nums">
                                {booking.timeLabel} - {booking.endTimeLabel}
                              </span>

                              <span class="w-16 shrink-0 truncate text-[13px] text-stone-700">
                                {booking.workerLabel}
                              </span>

                              <div class="w-36 shrink-0 leading-tight lg:w-48">
                                <div class="truncate text-[13px] font-medium text-stone-900">
                                  {booking.clientName} {booking.clientSurname}
                                </div>
                                <Show when={booking.clientTel}>
                                  <div class="truncate text-[11px] text-stone-600 tabular-nums">
                                    Tel: {booking.clientTel}
                                  </div>
                                </Show>
                              </div>

                              <div class="min-w-[120px] flex-1 truncate text-[13px] text-stone-800">
                                {booking.hasBlockedWith ? "** " : ""}
                                {booking.description}
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </Show>
                </Show>
              </div>
            </>
          }
        >
          {(id) => (
            <ClientDetailPanel
              clientId={id()}
              desktopClient={props.desktopClient}
              isWorker={props.isWorker}
              onBack={() => navigate(`/clientes${buildQuerySuffix()}`)}
              onClientUpdated={handleClientUpdated}
            />
          )}
        </Show>
      </section>
    </div>
  );
}
