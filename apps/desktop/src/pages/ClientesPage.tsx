import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopClientDetail,
  DesktopClientSummary,
  DesktopTodayBookingsResponse,
} from "@in-and-out/domain";
import { useNavigate, useParams } from "@solidjs/router";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { ClientDetailPanel } from "./ClientDetailPanel";

const CLIENTS_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 200;

function formatPhone(raw: string): string {
  return raw.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export interface ClientesPageProps {
  desktopClient: DesktopApiClient;
}

export function ClientesPage(props: ClientesPageProps) {
  const params = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [clients, setClients] = createSignal<DesktopClientSummary[]>([]);
  const [nextOffset, setNextOffset] = createSignal<number | null>(null);
  const [loadingClients, setLoadingClients] = createSignal(true);
  const [loadingMore, setLoadingMore] = createSignal(false);

  const [todayData, setTodayData] = createSignal<DesktopTodayBookingsResponse>({
    centers: [],
    bookings: [],
  });
  const [loadingBookings, setLoadingBookings] = createSignal(true);

  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [nowMs, setNowMs] = createSignal(Date.now());

  const selectedClientId = () => params.id ?? null;

  let clientsRequestSeq = 0;
  let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;

  const fetchClientsFirstPage = async (searchValue: string) => {
    const seq = ++clientsRequestSeq;
    setLoadingClients(true);
    setError(null);
    const trimmed = searchValue.trim();
    try {
      const page = await props.desktopClient.clients.list.query({
        offset: 0,
        limit: CLIENTS_PAGE_SIZE,
        ...(trimmed ? { search: trimmed } : {}),
      });
      if (seq !== clientsRequestSeq) return;
      setClients(page.items);
      setNextOffset(page.nextOffset);
    } catch (err) {
      if (seq !== clientsRequestSeq) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes");
    } finally {
      if (seq === clientsRequestSeq) {
        setLoadingClients(false);
      }
    }
  };

  const fetchNextClientsPage = async () => {
    const offset = nextOffset();
    if (offset === null || loadingMore() || loadingClients()) return;

    const seq = clientsRequestSeq;
    setLoadingMore(true);
    const trimmed = search().trim();
    try {
      const page = await props.desktopClient.clients.list.query({
        offset,
        limit: CLIENTS_PAGE_SIZE,
        ...(trimmed ? { search: trimmed } : {}),
      });
      if (seq !== clientsRequestSeq) return;
      setClients((prev) => [...prev, ...page.items]);
      setNextOffset(page.nextOffset);
    } catch (err) {
      if (seq !== clientsRequestSeq) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar más clientes");
    } finally {
      if (seq === clientsRequestSeq) {
        setLoadingMore(false);
      }
    }
  };

  const loadBookings = async () => {
    setLoadingBookings(true);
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
    await Promise.all([fetchClientsFirstPage(search()), loadBookings()]);
  };

  onMount(() => {
    void loadAll();
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    onCleanup(() => {
      clearInterval(timer);
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    });
  });

  const handleSearchInput = (value: string) => {
    setSearch(value);
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      void fetchClientsFirstPage(value);
    }, SEARCH_DEBOUNCE_MS);
  };

  const handleListScroll = (event: Event) => {
    const el = event.currentTarget as HTMLDivElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200) {
      void fetchNextClientsPage();
    }
  };

  const openClientDetail = (id: string) => {
    navigate(`/clientes/${encodeURIComponent(id)}`);
  };

  const handleClientUpdated = (updated: DesktopClientDetail) => {
    setClients((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              name: updated.name,
              surname: updated.surname,
              tel: updated.tel,
              email: updated.email,
            }
          : item,
      ),
    );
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
      {/* Left panel: dark modern client rail */}
      <section
        aria-label="Lista de clientes"
        class="flex h-72 min-h-0 w-full shrink-0 flex-col border-b border-white/10 bg-[#111111] text-white md:h-full md:w-[276px] md:border-r md:border-b-0"
      >
        <div class="flex items-center gap-1.5 border-b border-white/10 p-2.5">
          <div class="relative min-w-0 flex-1">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
            >
              <path
                fill-rule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                clip-rule="evenodd"
              />
            </svg>
            <input
              type="text"
              aria-label="Busca un cliente"
              placeholder="Busca un cliente ..."
              value={search()}
              onFocus={(e) => e.currentTarget.select()}
              onInput={(e) => handleSearchInput(e.currentTarget.value)}
              class="w-full rounded-lg border border-white/10 bg-white/[0.07] py-1.5 pr-2.5 pl-8 text-[13px] text-white transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white/[0.11] focus:outline-none"
            />
          </div>
          <button
            type="button"
            aria-label="Nuevo cliente"
            class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#56ab29] text-base font-semibold text-white transition hover:bg-[#64bf34]"
          >
            +
          </button>
        </div>

        <div
          class="desktop-dark-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5"
          onScroll={handleListScroll}
        >
          <Show
            when={!loadingClients()}
            fallback={<p class="p-3 text-xs text-stone-400">Cargando clientes...</p>}
          >
            <Show
              when={clients().length > 0}
              fallback={<p class="p-3 text-xs text-stone-400">No se encontraron clientes.</p>}
            >
              <For each={clients()}>
                {(client) => {
                  const isSelected = () => selectedClientId() === client.id;
                  return (
                    <button
                      type="button"
                      onClick={() => openClientDetail(client.id)}
                      class={`block w-full cursor-pointer rounded-lg border px-2.5 py-2 text-left transition-colors select-none ${
                        isSelected()
                          ? "border-[#56ab29]/60 bg-[#56ab29]/20"
                          : "border-transparent bg-white/[0.03] hover:bg-white/[0.08]"
                      }`}
                    >
                      <div class="truncate text-[13px] leading-snug">
                        <span class="font-medium text-stone-100 capitalize">
                          {client.name.toLowerCase()}
                        </span>
                        <Show when={client.surname}>
                          <span class="text-xs text-stone-400 capitalize">
                            {" "}
                            {client.surname.toLowerCase()}
                          </span>
                        </Show>
                      </div>
                      <div class="mt-1 flex items-center justify-between gap-2">
                        <span class="text-xs font-medium text-stone-300 tabular-nums">
                          {formatPhone(client.tel)}
                        </span>
                        <Show when={client.user}>
                          <span
                            class={`rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide ${
                              isSelected()
                                ? "bg-[#56ab29]/30 text-[#d3edc4]"
                                : "bg-white/[0.07] text-stone-400"
                            }`}
                          >
                            {client.user}
                          </span>
                        </Show>
                      </div>
                    </button>
                  );
                }}
              </For>
              <Show when={loadingMore()}>
                <p class="py-2 text-center text-xs text-stone-400">Cargando más...</p>
              </Show>
            </Show>
          </Show>
        </div>
      </section>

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
              onBack={() => navigate("/clientes")}
              onClientUpdated={handleClientUpdated}
            />
          )}
        </Show>
      </section>
    </div>
  );
}
