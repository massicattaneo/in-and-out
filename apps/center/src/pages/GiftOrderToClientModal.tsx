import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientSummary } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { formatClientPhone } from "./ClientSearchRail";

export interface GiftOrderToClientModalProps {
  open: boolean;
  itemTitle: string;
  desktopClient: DesktopApiClient;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (targetClientId: string) => void;
}

export function GiftOrderToClientModal(props: GiftOrderToClientModalProps) {
  const [search, setSearch] = createSignal("");
  const [results, setResults] = createSignal<DesktopClientSummary[]>([]);
  const [selected, setSelected] = createSignal<DesktopClientSummary | null>(null);
  const [loading, setLoading] = createSignal(false);

  const loadClients = async (query: string) => {
    setLoading(true);
    try {
      const res = await props.desktopClient.clients.list.query({
        offset: 0,
        limit: 30,
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      setResults(res.items);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (props.open) {
      setSearch("");
      setSelected(null);
      void loadClients("");
    }
  });

  return (
    <DesktopModal
      open={props.open}
      titleId="gift-order-client-title"
      title="Convertir en bono para cliente"
      subtitle={props.itemTitle}
      busy={props.busy}
      onClose={() => props.onClose()}
    >
      <div class="space-y-3 p-5">
        <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
          Seleccionado:{" "}
          <strong class="text-stone-900">
            {selected() ? `${selected()!.name} ${selected()!.surname}`.trim() : "NINGUNO"}
          </strong>
        </div>

        <input
          type="text"
          aria-label="Buscar cliente destinatario"
          placeholder="Buscar cliente por nombre, teléfono o email..."
          value={search()}
          onInput={(e) => {
            const val = e.currentTarget.value;
            setSearch(val);
            void loadClients(val);
          }}
          class="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />

        <div class="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-1.5">
          <Show when={!loading()} fallback={<p class="p-2 text-xs text-stone-500">Buscando...</p>}>
            <For each={results()}>
              {(cli) => (
                <button
                  type="button"
                  onClick={() => setSelected(cli)}
                  class={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                    selected()?.id === cli.id
                      ? "bg-[#56ab29]/20 font-semibold text-stone-900"
                      : "hover:bg-stone-100"
                  }`}
                >
                  <span class="capitalize">
                    {cli.name.toLowerCase()} {cli.surname.toLowerCase()}
                  </span>
                  <span class="text-stone-500 tabular-nums">{formatClientPhone(cli.tel)}</span>
                </button>
              )}
            </For>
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
            onClick={() => {
              const target = selected();
              if (target) props.onConfirm(target.id);
            }}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Convirtiendo..." : "Confirmar regalo"}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}
