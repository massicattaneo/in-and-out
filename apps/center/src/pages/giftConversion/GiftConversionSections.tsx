import type { DesktopClientSummary, DesktopPendingOnlineGift } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";
import { formatClientPhone } from "../ClientSearchRail";
import type { GiftConversionTab, NewClientDraft } from "./giftConversionDraft";

export function GiftConversionSummary(props: { gift: DesktopPendingOnlineGift }) {
  return (
    <div class="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
      <div class="space-y-1">
        <For each={props.gift.items}>
          {(item) => (
            <div class="flex items-baseline gap-1.5">
              <span class="font-semibold text-[#36671b]">{item.count} ×</span>
              <Show when={item.type}>
                {(type) => <span class="text-stone-500">{type()}:</span>}
              </Show>
              <span class="font-medium text-stone-900">{item.title}</span>
            </div>
          )}
        </For>
        <Show when={props.gift.creditAmountEur > 0}>
          <div class="flex items-baseline gap-1.5">
            <span class="font-semibold text-[#36671b]">Tarjeta crédito:</span>
            <span class="font-semibold text-stone-900">
              {formatCurrencyEur(props.gift.creditAmountEur)}
            </span>
          </div>
        </Show>
      </div>
    </div>
  );
}

export function GiftConversionTabSwitcher(props: {
  activeTab: GiftConversionTab;
  onSelectTab: (tab: GiftConversionTab) => void;
}) {
  return (
    <div role="tablist" class="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
      <button
        type="button"
        role="tab"
        aria-selected={props.activeTab === "existing"}
        onClick={() => props.onSelectTab("existing")}
        class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          props.activeTab === "existing"
            ? "bg-white text-stone-900 shadow-2xs"
            : "text-stone-500 hover:text-stone-800"
        }`}
      >
        Cliente existente
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={props.activeTab === "new"}
        onClick={() => props.onSelectTab("new")}
        class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          props.activeTab === "new"
            ? "bg-white text-stone-900 shadow-2xs"
            : "text-stone-500 hover:text-stone-800"
        }`}
      >
        Nuevo cliente
      </button>
    </div>
  );
}

export interface ExistingClientConversionTabProps {
  search: string;
  results: DesktopClientSummary[];
  selected: DesktopClientSummary | null;
  loadingClients: boolean;
  busy: boolean;
  onSearchInput: (query: string) => void;
  onSelectClient: (client: DesktopClientSummary) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function ExistingClientConversionTab(props: ExistingClientConversionTabProps) {
  return (
    <div class="space-y-3">
      <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
        Seleccionado:{" "}
        <strong class="text-stone-900">
          {props.selected ? `${props.selected.name} ${props.selected.surname}`.trim() : "NINGUNO"}
        </strong>
      </div>

      <input
        type="text"
        aria-label="Buscar cliente destinatario"
        placeholder="Buscar cliente por nombre, teléfono o email..."
        value={props.search}
        onInput={(e) => props.onSearchInput(e.currentTarget.value)}
        class="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
      />

      <div class="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-1.5">
        <Show
          when={!props.loadingClients}
          fallback={<p class="p-2 text-xs text-stone-500">Buscando...</p>}
        >
          <Show
            when={props.results.length > 0}
            fallback={<p class="p-2 text-xs text-stone-500">Sin resultados.</p>}
          >
            <For each={props.results}>
              {(cli) => (
                <button
                  type="button"
                  onClick={() => props.onSelectClient(cli)}
                  class={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition ${
                    props.selected?.id === cli.id
                      ? "bg-[#111111] text-white"
                      : "text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  <span class="truncate font-medium">
                    {`${cli.name} ${cli.surname}`.trim() || cli.email || cli.id}
                  </span>
                  <span
                    class={`ml-2 shrink-0 text-[11px] ${
                      props.selected?.id === cli.id ? "text-stone-300" : "text-stone-500"
                    }`}
                  >
                    {formatClientPhone(cli.tel) || cli.email}
                  </span>
                </button>
              )}
            </For>
          </Show>
        </Show>
      </div>

      <div class="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onClose()}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={props.busy || !props.selected}
          onClick={() => props.onConfirm()}
          class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.busy ? "Convirtiendo..." : "Confirmar"}
        </button>
      </div>
    </div>
  );
}

export interface NewClientConversionTabProps {
  draft: NewClientDraft;
  busy: boolean;
  onFieldChange: <K extends keyof NewClientDraft>(field: K, value: string) => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

export function NewClientConversionTab(props: NewClientConversionTabProps) {
  return (
    <form onSubmit={(e) => props.onSubmit(e)} class="space-y-3">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="gift-new-client-name" class="block text-xs font-medium text-stone-700">
            Nombre *
          </label>
          <input
            id="gift-new-client-name"
            type="text"
            value={props.draft.name}
            onInput={(e) => props.onFieldChange("name", e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <div>
          <label for="gift-new-client-surname" class="block text-xs font-medium text-stone-700">
            Apellidos
          </label>
          <input
            id="gift-new-client-surname"
            type="text"
            value={props.draft.surname}
            onInput={(e) => props.onFieldChange("surname", e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="gift-new-client-tel" class="block text-xs font-medium text-stone-700">
            Teléfono
          </label>
          <input
            id="gift-new-client-tel"
            type="tel"
            value={props.draft.tel}
            onInput={(e) => props.onFieldChange("tel", e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <div>
          <label for="gift-new-client-email" class="block text-xs font-medium text-stone-700">
            Email
          </label>
          <input
            id="gift-new-client-email"
            type="email"
            value={props.draft.email}
            onInput={(e) => props.onFieldChange("email", e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label for="gift-new-client-notes" class="block text-xs font-medium text-stone-700">
          Notas
        </label>
        <textarea
          id="gift-new-client-notes"
          rows={2}
          value={props.draft.notes}
          onInput={(e) => props.onFieldChange("notes", e.currentTarget.value)}
          class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onClose()}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={props.busy}
          class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.busy ? "Guardando..." : "Crear y convertir"}
        </button>
      </div>
    </form>
  );
}
