import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientSummary } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatClientPhone } from "./ClientSearchRail";
import { DesktopModal } from "./DesktopModal";
import type { TodayBookingItem } from "./TodayBookingCard";

export interface LinkBookingClientModalProps {
  booking: TodayBookingItem | null;
  desktopClient: DesktopApiClient;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (booking: TodayBookingItem, client: DesktopClientSummary) => void;
}

export function LinkBookingClientModal(props: LinkBookingClientModalProps) {
  const [search, setSearch] = createSignal("");
  const [results, setResults] = createSignal<DesktopClientSummary[]>([]);
  const [selected, setSelected] = createSignal<DesktopClientSummary | null>(null);
  const [loading, setLoading] = createSignal(false);
  let searchInputRef: HTMLInputElement | undefined;
  let requestCounter = 0;

  const loadClients = async (query: string) => {
    const seq = ++requestCounter;
    setLoading(true);
    try {
      const res = await props.desktopClient.clients.list.query({
        offset: 0,
        limit: 30,
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      if (seq === requestCounter) {
        setResults(res.items);
      }
    } finally {
      if (seq === requestCounter) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    const booking = props.booking;
    if (!booking) return;
    const initialQuery = `${booking.clientName} ${booking.clientSurname}`.trim() || booking.clientTel;
    setSearch(initialQuery);
    setSelected(null);
    void loadClients(initialQuery);
    queueMicrotask(() => searchInputRef?.focus());
  });

  const subtitle = () => {
    const b = props.booking;
    if (!b) return "";
    return `${b.timeLabel} – ${b.endTimeLabel} · ${b.workerLabel} · ${b.description}`;
  };

  const confirmSelected = () => {
    const b = props.booking;
    const cli = selected();
    if (b && cli) props.onConfirm(b, cli);
  };

  return (
    <DesktopModal
      open={Boolean(props.booking)}
      titleId="link-booking-client-title"
      title="Vincular cliente a la cita"
      subtitle={subtitle()}
      busy={props.busy}
      onClose={() => props.onClose()}
    >
      <div class="space-y-3 p-5">
        <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
          Cliente seleccionado:{" "}
          <strong class="text-stone-900">
            {selected() ? `${selected()!.name} ${selected()!.surname}`.trim() : "Ninguno"}
          </strong>
        </div>

        <input
          ref={searchInputRef}
          type="search"
          aria-label="Buscar cliente para vincular"
          placeholder="Buscar cliente por nombre, teléfono o email..."
          value={search()}
          onInput={(e) => {
            const val = e.currentTarget.value;
            setSearch(val);
            void loadClients(val);
          }}
          class="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />

        <div class="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-1.5">
          <Show
            when={!loading()}
            fallback={<p class="p-2 text-xs text-stone-500">Buscando clientes...</p>}
          >
            <Show
              when={results().length > 0}
              fallback={
                <p class="p-2 text-xs text-stone-500">No se encontraron clientes con esa búsqueda.</p>
              }
            >
              <For each={results()}>
                {(cli) => (
                  <button
                    type="button"
                    onClick={() => setSelected(cli)}
                    onDblClick={() => {
                      setSelected(cli);
                      if (props.booking && !props.busy) props.onConfirm(props.booking, cli);
                    }}
                    class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                      selected()?.id === cli.id
                        ? "bg-[#56ab29]/20 font-semibold text-stone-900"
                        : "hover:bg-stone-100"
                    }`}
                  >
                    <div class="min-w-0">
                      <div class="truncate capitalize">
                        {cli.name.toLowerCase()} {cli.surname.toLowerCase()}
                      </div>
                      <Show when={cli.email}>
                        <div class="truncate text-[10.5px] font-normal text-stone-500">
                          {cli.email}
                        </div>
                      </Show>
                    </div>
                    <span class="shrink-0 text-stone-500 tabular-nums">
                      {formatClientPhone(cli.tel)}
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </Show>
        </div>

        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!selected() || props.busy}
            onClick={confirmSelected}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.busy ? "Vinculando..." : "Vincular cliente"}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}
