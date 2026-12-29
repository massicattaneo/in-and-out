import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminMergeClientCandidate } from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

function formatDateEs(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function fullName(c: AdminMergeClientCandidate): string {
  return [c.name, c.surname].filter(Boolean).join(" ") || "Sin nombre";
}

function ClientSearchBox(props: {
  adminClient: AdminApiClient;
  disabledIds: ReadonlySet<string>;
  placeholder: string;
  onPick: (client: AdminMergeClientCandidate) => void;
}) {
  const [query, setQuery] = createSignal("");
  const [searching, setSearching] = createSignal(false);
  const [results, setResults] = createSignal<AdminMergeClientCandidate[]>([]);
  const [hasSearched, setHasSearched] = createSignal(false);
  const [searchError, setSearchError] = createSignal<string | null>(null);

  const handleSearch = async (e: SubmitEvent) => {
    e.preventDefault();
    const trimmed = query().trim();
    if (!trimmed || searching()) return;
    setSearching(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const items = await props.adminClient.settings.searchMergeClients.query({
        query: trimmed,
        limit: 15,
      });
      setResults(items);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Error al buscar clientes.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div class="space-y-2.5">
      <form onSubmit={(e) => void handleSearch(e)} class="flex gap-2">
        <input
          type="text"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          placeholder={props.placeholder}
          class="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={searching() || !query().trim()}
          class="shrink-0 cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {searching() ? "..." : "Buscar"}
        </button>
      </form>

      <Show when={searchError()}>{(msg) => <div class="text-xs text-rose-700">{msg()}</div>}</Show>

      <Show when={results().length > 0}>
        <div class="max-h-52 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/50">
          <For each={results()}>
            {(candidate) => (
              <button
                type="button"
                disabled={props.disabledIds.has(candidate.id)}
                onClick={() => {
                  props.onPick(candidate);
                  setResults([]);
                  setHasSearched(false);
                }}
                class="flex w-full cursor-pointer items-start justify-between gap-2 px-3 py-2 text-left transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="truncate text-xs font-semibold text-stone-900">
                      {fullName(candidate)}
                    </span>
                    <Show when={candidate.activeOnlineSessionsCount > 0}>
                      <span class="rounded border border-emerald-200 bg-emerald-50 px-1 py-0.5 text-[9px] font-semibold text-emerald-800">
                        Online
                      </span>
                    </Show>
                  </div>
                  <div class="truncate text-[11px] text-stone-500">
                    {[candidate.email, candidate.tel].filter(Boolean).join(" · ") || "Sin contacto"}
                  </div>
                  <div class="font-mono text-[10px] text-stone-400">{candidate.id}</div>
                </div>
                <div class="shrink-0 text-right text-[10px] text-stone-500 tabular-nums">
                  <div>{candidate.visitsCount} visitas</div>
                  <div>Últ: {formatDateEs(candidate.lastVisited)}</div>
                </div>
              </button>
            )}
          </For>
        </div>
      </Show>

      <Show when={hasSearched() && !searching() && results().length === 0 && !searchError()}>
        <div class="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-500">
          No se encontraron clientes activos para "{query()}".
        </div>
      </Show>
    </div>
  );
}

function SelectedClientCard(props: {
  client: AdminMergeClientCandidate;
  actions?: {
    onPromote?: () => void;
    onRemove?: () => void;
  };
}) {
  return (
    <div class="space-y-1 rounded-xl border border-stone-200 bg-stone-50/60 p-3 text-xs">
      <div class="flex items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="font-bold text-stone-900">{fullName(props.client)}</span>
          <Show when={props.client.activeOnlineSessionsCount > 0}>
            <span class="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
              Sesión online activa
            </span>
          </Show>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <Show when={props.actions?.onPromote}>
            <button
              type="button"
              onClick={() => props.actions?.onPromote?.()}
              class="cursor-pointer text-[11px] font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
            >
              Hacer principal
            </button>
          </Show>
          <Show when={props.actions?.onRemove}>
            <button
              type="button"
              onClick={() => props.actions?.onRemove?.()}
              class="cursor-pointer text-[11px] font-medium text-stone-500 underline underline-offset-2 hover:text-rose-700"
            >
              Quitar
            </button>
          </Show>
        </div>
      </div>

      <div class="text-stone-600">
        {[props.client.email || "Sin email", props.client.tel || "Sin teléfono"].join(" · ")}
      </div>
      <div class="text-[11px] text-stone-500 tabular-nums">
        {props.client.visitsCount} visitas · Alta: {formatDateEs(props.client.created)} · Última:{" "}
        {formatDateEs(props.client.lastVisited)}
      </div>
      <Show when={props.client.notes}>
        <div class="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] text-stone-600">
          {props.client.notes}
        </div>
      </Show>
      <div class="font-mono text-[10px] text-stone-400">ID: {props.client.id}</div>
    </div>
  );
}

export function PrimaryClientPickerPanel(props: {
  adminClient: AdminApiClient;
  selected: AdminMergeClientCandidate | null;
  excludedIds: ReadonlySet<string>;
  onSelect: (client: AdminMergeClientCandidate) => void;
  onClear: () => void;
}) {
  return (
    <div class="rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
          Cliente Principal (se mantiene)
        </span>
        <Show when={props.selected}>
          <button
            type="button"
            onClick={() => props.onClear()}
            class="cursor-pointer text-[11px] font-medium text-stone-500 underline underline-offset-2 hover:text-stone-900"
          >
            Cambiar
          </button>
        </Show>
      </div>

      <div class="mt-3">
        <Show
          when={props.selected}
          fallback={
            <ClientSearchBox
              adminClient={props.adminClient}
              disabledIds={props.excludedIds}
              placeholder="Buscar cliente principal (nombre, tel, email, ID)..."
              onPick={props.onSelect}
            />
          }
        >
          {(client) => <SelectedClientCard client={client()} />}
        </Show>
      </div>
    </div>
  );
}

export function DuplicateClientsPickerPanel(props: {
  adminClient: AdminApiClient;
  selected: readonly AdminMergeClientCandidate[];
  excludedIds: ReadonlySet<string>;
  onAdd: (client: AdminMergeClientCandidate) => void;
  onRemove: (id: string) => void;
  onPromoteToPrimary: (client: AdminMergeClientCandidate) => void;
  onClearAll: () => void;
}) {
  return (
    <div class="rounded-2xl border border-rose-200 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
          Duplicados a absorber ({props.selected.length})
        </span>
        <Show when={props.selected.length > 0}>
          <button
            type="button"
            onClick={() => props.onClearAll()}
            class="cursor-pointer text-[11px] font-medium text-stone-500 underline underline-offset-2 hover:text-rose-700"
          >
            Vaciar lista
          </button>
        </Show>
      </div>

      <div class="mt-3 space-y-2.5">
        <Show when={props.selected.length > 0}>
          <div class="max-h-64 space-y-2 overflow-y-auto pr-0.5">
            <For each={props.selected}>
              {(dup) => (
                <SelectedClientCard
                  client={dup}
                  actions={{
                    onPromote: () => props.onPromoteToPrimary(dup),
                    onRemove: () => props.onRemove(dup.id),
                  }}
                />
              )}
            </For>
          </div>
        </Show>

        <ClientSearchBox
          adminClient={props.adminClient}
          disabledIds={props.excludedIds}
          placeholder={
            props.selected.length > 0
              ? "Añadir otro cliente duplicado a esta fusión..."
              : "Buscar cliente(s) duplicado(s)..."
          }
          onPick={props.onAdd}
        />
      </div>
    </div>
  );
}
