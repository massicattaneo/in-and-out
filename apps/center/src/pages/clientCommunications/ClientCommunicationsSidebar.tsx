import type { DesktopClientCommunicationItem, DesktopClientDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatCommunicationDate,
  getActionBadgeClass,
  getActionBadgeLabel,
} from "./communicationTemplates";

export interface ClientCommunicationsSidebarProps {
  client: DesktopClientDetail;
  items: readonly DesktopClientCommunicationItem[];
  selectedHistoryId: string | null;
  onEditClient: () => void;
  onSelectHistoryItem: (communicationId: string) => void;
}

/** Left column showing client contact summary and chronological sent email history. */
export function ClientCommunicationsSidebar(props: ClientCommunicationsSidebarProps) {
  return (
    <div class="flex min-h-0 flex-col gap-2.5 lg:col-span-4 xl:col-span-3">
      {/* Client summary card */}
      <div class="shrink-0 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="truncate text-sm font-semibold text-stone-900 capitalize">
              {props.client.name.toLowerCase()} {props.client.surname.toLowerCase()}
            </div>
            <div class="mt-0.5 text-xs text-stone-600">{props.client.tel || "Sin teléfono"}</div>
            <div class="mt-0.5 truncate text-xs">
              <Show
                when={props.client.email}
                fallback={<span class="font-medium text-amber-700">Sin email registrado</span>}
              >
                <span class="text-[#36671b]">{props.client.email}</span>
              </Show>
            </div>
          </div>
          <button
            type="button"
            onClick={() => props.onEditClient()}
            class="shrink-0 cursor-pointer rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Editar
          </button>
        </div>
      </div>

      {/* Sent communications list */}
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
        <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
          <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
            Historial enviado
          </span>
          <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
            {props.items.length}
          </span>
        </div>

        <div class="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto">
          <Show
            when={props.items.length > 0}
            fallback={
              <div class="p-4 text-center text-xs text-stone-500">
                No hay comunicaciones enviadas a este cliente.
              </div>
            }
          >
            <For each={props.items}>
              {(item) => {
                const isSelected = () => props.selectedHistoryId === item.id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectHistoryItem(item.id)}
                    class={`flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition ${
                      isSelected()
                        ? "bg-[#f2f9ee] ring-1 ring-[#56ab29]/30 ring-inset"
                        : "hover:bg-stone-50"
                    }`}
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span
                        class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getActionBadgeClass(
                          item.action,
                        )}`}
                      >
                        {getActionBadgeLabel(item.action)}
                      </span>
                      <span class="text-[10px] text-stone-500">
                        {formatCommunicationDate(item.date)}
                      </span>
                    </div>
                    <div class="truncate text-xs font-medium text-stone-900">{item.subject}</div>
                    <div class="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                      <span class="truncate">{item.email || "—"}</span>
                      <span class="shrink-0 font-medium text-[#36671b]">
                        {item.sent ? "Enviado" : "Pendiente"}
                      </span>
                    </div>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </div>
    </div>
  );
}
