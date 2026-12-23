import {
  DESKTOP_BUY_EXPIRATION_LABEL,
  type DesktopClientOrder,
  type DesktopClientOrderActiveCartEntry,
  type DesktopClientOrderActiveTreatmentGroup,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatCurrencyEur, formatLongSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

function formatOrderLongDate(order: DesktopClientOrder): string {
  const ts = order.timestamp || (order.created ? Date.parse(order.created) : 0);
  if (!ts || !Number.isFinite(ts)) return order.created || "—";
  return formatLongSpanishDate(getMadridDateTimeParts(ts).dateStr);
}

interface OnlineOrderEntryRowProps {
  order: DesktopClientOrder;
  entry: DesktopClientOrderActiveCartEntry;
  onConvertOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onGiftOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onMarkProductSent: (order: DesktopClientOrder, entry: DesktopClientOrderActiveCartEntry) => void;
}

function OnlineOrderEntryRow(props: OnlineOrderEntryRowProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-stone-200/80 px-2.5 py-1.5 text-xs">
      <div class="min-w-0 flex-1">
        <div class="font-medium text-stone-900">{props.entry.title}</div>
        <Show when={props.entry.kind === "product" && props.order.sendTo}>
          <div class="mt-0.5 text-[11px] text-stone-600">
            <Show when={props.order.sendTo!.isGift}>
              <span class="mr-1.5 font-semibold text-rose-600">ES UN REGALO ·</span>
            </Show>
            Enviar a: {props.order.sendTo!.name}, {props.order.sendTo!.address} (
            {props.order.sendTo!.city} {props.order.sendTo!.cap}) Tel: {props.order.sendTo!.tel}
          </div>
        </Show>
      </div>

      <Show
        when={props.entry.kind === "bonusCard"}
        fallback={
          <button
            type="button"
            disabled={props.entry.used}
            onClick={() => props.onMarkProductSent(props.order, props.entry)}
            class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {props.entry.used ? "UTILIZADO" : "ENVIAR EL PRODUCTO"}
          </button>
        }
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={props.entry.used}
            onClick={() => props.onConvertOrderBonusCard(props.order, props.entry)}
            class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {props.entry.used ? "UTILIZADO" : "CONVERTIR EN BONO"}
          </button>
          <Show when={!props.entry.used}>
            <button
              type="button"
              onClick={() => props.onGiftOrderBonusCard(props.order, props.entry)}
              class="cursor-pointer rounded-md border border-stone-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 uppercase hover:bg-stone-50"
            >
              CONVERTIR PARA OTRO CLIENTE
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}

interface OnlineOrderCardProps {
  order: DesktopClientOrder;
  lockedExpired: boolean;
  onRequestReopen: (orderId: string) => void;
  onUseOrderTreatment: (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => void;
  onConvertOrderTreatmentBonus: (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => void;
  onConvertOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onGiftOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onMarkProductSent: (order: DesktopClientOrder, entry: DesktopClientOrderActiveCartEntry) => void;
}

function OnlineOrderCard(props: OnlineOrderCardProps) {
  return (
    <div class="rounded-lg bg-stone-100 p-2.5">
      <Show
        when={!props.lockedExpired}
        fallback={
          <div class="space-y-2 text-xs">
            <p class="font-semibold text-rose-600 uppercase">
              ESTA COMPRA ES MÁS ANTIGUA DE {DESKTOP_BUY_EXPIRATION_LABEL.toUpperCase()}
            </p>
            <p class="text-stone-700">COMPRADO: {formatOrderLongDate(props.order)}</p>
            <button
              type="button"
              onClick={() => props.onRequestReopen(props.order.id)}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white uppercase hover:bg-[#499322]"
            >
              REACTIVAR
            </button>
          </div>
        }
      >
        <div class="mb-2 flex items-center justify-between text-xs text-stone-600">
          <span>{formatOrderLongDate(props.order)}</span>
          <span class="font-semibold text-stone-900 tabular-nums">
            {formatCurrencyEur(props.order.amountEur)}
          </span>
        </div>

        <div class="space-y-1.5">
          <For each={props.order.activeTreatmentGroups}>
            {(group) => (
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-stone-200/80 px-2.5 py-1.5 text-xs">
                <span class="font-medium text-stone-900">
                  {group.unusedCount} x {group.title}
                </span>
                <Show
                  when={!group.allUsed}
                  fallback={
                    <span class="rounded bg-stone-300 px-2.5 py-1 text-[11px] font-semibold text-stone-600 uppercase">
                      UTILIZADO
                    </span>
                  }
                >
                  <button
                    type="button"
                    onClick={() =>
                      group.unusedCount === 1
                        ? props.onUseOrderTreatment(props.order, group)
                        : props.onConvertOrderTreatmentBonus(props.order, group)
                    }
                    class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322]"
                  >
                    {group.unusedCount === 1 ? "USAR" : "CONVERTIR EN BONO"}
                  </button>
                </Show>
              </div>
            )}
          </For>

          <For each={props.order.activeBonusAndProductItems}>
            {(entry) => (
              <OnlineOrderEntryRow
                order={props.order}
                entry={entry}
                onConvertOrderBonusCard={props.onConvertOrderBonusCard}
                onGiftOrderBonusCard={props.onGiftOrderBonusCard}
                onMarkProductSent={props.onMarkProductSent}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

export interface ClientOnlineOrdersSectionProps {
  activeOrders: readonly DesktopClientOrder[];
  expanded: boolean;
  reopenedOrderIds: ReadonlySet<string>;
  onToggle: () => void;
  onRequestReopen: (orderId: string) => void;
  onUseOrderTreatment: (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => void;
  onConvertOrderTreatmentBonus: (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => void;
  onConvertOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onGiftOrderBonusCard: (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => void;
  onMarkProductSent: (order: DesktopClientOrder, entry: DesktopClientOrderActiveCartEntry) => void;
}

export function ClientOnlineOrdersSection(props: ClientOnlineOrdersSectionProps) {
  return (
    <Show when={props.activeOrders.length > 0}>
      <div class="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
        <button
          type="button"
          aria-expanded={props.expanded}
          onClick={() => props.onToggle()}
          class="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-black/[0.03]"
        >
          <span class="text-sm font-medium text-stone-700">COMPRAS ONLINE NO USADAS</span>
          <div class="flex items-center gap-3">
            <span class="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700 tabular-nums">
              {props.activeOrders.length}
            </span>
            <span
              class={`text-xs text-stone-500 transition-transform ${
                props.expanded ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            >
              ▾
            </span>
          </div>
        </button>

        <Show when={props.expanded}>
          <div class="space-y-2 border-t border-stone-200/80 p-3">
            <For each={props.activeOrders}>
              {(order) => (
                <OnlineOrderCard
                  order={order}
                  lockedExpired={order.expired && !props.reopenedOrderIds.has(order.id)}
                  onRequestReopen={props.onRequestReopen}
                  onUseOrderTreatment={props.onUseOrderTreatment}
                  onConvertOrderTreatmentBonus={props.onConvertOrderTreatmentBonus}
                  onConvertOrderBonusCard={props.onConvertOrderBonusCard}
                  onGiftOrderBonusCard={props.onGiftOrderBonusCard}
                  onMarkProductSent={props.onMarkProductSent}
                />
              )}
            </For>
          </div>
        </Show>
      </div>
    </Show>
  );
}
