import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  formatThousands,
  type DesktopClientDetail,
  type DesktopClientSummary,
} from "@in-and-out/domain";
import { createEffect, For, type JSX, onCleanup, onMount, Show, createSignal } from "solid-js";
import { ClientFormModal } from "./ClientFormModal";

const CLIENTS_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 200;

export function formatClientPhone(raw: string): string {
  return formatThousands(raw, " ");
}

function applyUpdatedClient(
  prev: readonly DesktopClientSummary[],
  updated: DesktopClientDetail,
): DesktopClientSummary[] {
  if (updated.inactive) {
    return prev.filter((item) => item.id !== updated.id);
  }
  return prev.map((item) =>
    item.id === updated.id
      ? {
          ...item,
          name: updated.name,
          surname: updated.surname,
          tel: updated.tel,
          email: updated.email,
        }
      : item,
  );
}

function ClientSearchHeader(props: {
  search: string;
  onInputRef: (el: HTMLInputElement) => void;
  onSearchInput: (value: string) => void;
  onCreateClick: () => void;
}) {
  return (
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
          ref={(el) => props.onInputRef(el)}
          type="text"
          aria-label="Busca un cliente"
          placeholder="Busca un cliente ..."
          value={props.search}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => props.onSearchInput(e.currentTarget.value)}
          class="w-full rounded-lg border border-white/10 bg-white/[0.07] py-1.5 pr-2.5 pl-8 text-[13px] text-white transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white/[0.11] focus:outline-none"
        />
      </div>
      <button
        type="button"
        aria-label="Nuevo cliente"
        onClick={() => props.onCreateClick()}
        class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#56ab29] text-base font-semibold text-white transition hover:bg-[#64bf34]"
      >
        +
      </button>
    </div>
  );
}

function ClientSearchResultsList(props: {
  clients: readonly DesktopClientSummary[];
  selectedClientId?: string | null;
  loadingClients: boolean;
  loadingMore: boolean;
  onClientSelect: (client: DesktopClientSummary) => void;
  onScroll: (event: Event) => void;
}) {
  return (
    <div
      class="desktop-dark-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5"
      onScroll={(e) => props.onScroll(e)}
    >
      <Show
        when={!props.loadingClients}
        fallback={<p class="p-3 text-xs text-stone-400">Cargando clientes...</p>}
      >
        <Show
          when={props.clients.length > 0}
          fallback={<p class="p-3 text-xs text-stone-400">No se encontraron clientes.</p>}
        >
          <For each={props.clients}>
            {(client) => {
              const isSelected = () => props.selectedClientId === client.id;
              return (
                <button
                  type="button"
                  onClick={() => props.onClientSelect(client)}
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
                      {formatClientPhone(client.tel)}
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
          <Show when={props.loadingMore}>
            <p class="py-2 text-center text-xs text-stone-400">Cargando más...</p>
          </Show>
        </Show>
      </Show>
    </div>
  );
}

export interface ClientSearchRailProps {
  desktopClient: DesktopApiClient;
  selectedClientId?: string | null;
  updatedClient?: DesktopClientDetail | null;
  onClientSelect: (client: DesktopClientSummary) => void;
  onError?: (message: string) => void;
  reloadTrigger?: number;
  topSlot?: JSX.Element;
  autoFocusSearch?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
}

/** Shared dark client search + infinite scroll left rail used in the clients and cash views. */
export function ClientSearchRail(props: ClientSearchRailProps) {
  const [clients, setClients] = createSignal<DesktopClientSummary[]>([]);
  const [nextOffset, setNextOffset] = createSignal<number | null>(null);
  const [loadingClients, setLoadingClients] = createSignal(true);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [internalSearch, setInternalSearch] = createSignal("");
  const [createOpen, setCreateOpen] = createSignal(false);

  const search = () => (props.searchQuery !== undefined ? props.searchQuery : internalSearch());

  let searchInputRef: HTMLInputElement | undefined;
  let clientsRequestSeq = 0;
  let lastFetchedSearch: string | null = null;
  let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;

  const scheduleSearchFetch = (searchValue: string) => {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      void fetchClientsFirstPage(searchValue);
    }, SEARCH_DEBOUNCE_MS);
  };

  const fetchClientsFirstPage = async (searchValue: string) => {
    const seq = ++clientsRequestSeq;
    lastFetchedSearch = searchValue.trim();
    setLoadingClients(true);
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
      props.onError?.(err instanceof Error ? err.message : "No se pudieron cargar los clientes");
    } finally {
      if (seq === clientsRequestSeq) setLoadingClients(false);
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
      props.onError?.(err instanceof Error ? err.message : "No se pudieron cargar más clientes");
    } finally {
      if (seq === clientsRequestSeq) setLoadingMore(false);
    }
  };

  onMount(() => {
    void fetchClientsFirstPage(search());
    if (props.autoFocusSearch) queueMicrotask(() => searchInputRef?.focus());
    onCleanup(() => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    });
  });

  createEffect(() => {
    const updated = props.updatedClient;
    if (updated) setClients((prev) => applyUpdatedClient(prev, updated));
  });

  createEffect(() => {
    if ((props.reloadTrigger ?? 0) > 0) void fetchClientsFirstPage(search());
  });

  createEffect(() => {
    if (props.searchQuery === undefined) return;
    const trimmed = props.searchQuery.trim();
    if (lastFetchedSearch !== null && trimmed !== lastFetchedSearch) {
      scheduleSearchFetch(props.searchQuery);
    }
  });

  const handleSearchInput = (value: string) => {
    if (props.onSearchChange) props.onSearchChange(value);
    else setInternalSearch(value);
    scheduleSearchFetch(value);
  };

  const handleListScroll = (event: Event) => {
    const el = event.currentTarget as HTMLDivElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200) {
      void fetchNextClientsPage();
    }
  };

  return (
    <section
      aria-label="Lista de clientes"
      class="flex h-80 min-h-0 w-full shrink-0 flex-col border-b border-white/10 bg-[#111111] text-white md:h-full md:w-[276px] md:border-r md:border-b-0"
    >
      <Show when={props.topSlot}>{(slot) => <div class="shrink-0">{slot()}</div>}</Show>

      <ClientSearchHeader
        search={search()}
        onInputRef={(el) => {
          searchInputRef = el;
        }}
        onSearchInput={handleSearchInput}
        onCreateClick={() => setCreateOpen(true)}
      />

      <ClientSearchResultsList
        clients={clients()}
        selectedClientId={props.selectedClientId}
        loadingClients={loadingClients()}
        loadingMore={loadingMore()}
        onClientSelect={(client) => props.onClientSelect(client)}
        onScroll={handleListScroll}
      />

      <ClientFormModal
        open={createOpen()}
        mode="create"
        desktopClient={props.desktopClient}
        onClose={() => setCreateOpen(false)}
        onSaved={(created) => {
          setCreateOpen(false);
          const summary: DesktopClientSummary = {
            id: created.id,
            name: created.name,
            surname: created.surname,
            tel: created.tel,
            email: created.email,
            user: created.user,
          };
          void fetchClientsFirstPage(search());
          props.onClientSelect(summary);
        }}
      />
    </section>
  );
}
