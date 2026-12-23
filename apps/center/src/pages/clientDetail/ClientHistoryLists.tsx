import type {
  DesktopClientBonus,
  DesktopClientBonusTreatmentItem,
  DesktopClientOrder,
  DesktopClientWorkspaceResponse,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { ClientBonusCard } from "../ClientBonusCard";
import { formatCurrencyEur } from "../cashDateUtils";
import { formatTimestampLong, formatTimestampShort } from "./clientDetailFormatting";

type ClientCashMovement = DesktopClientWorkspaceResponse["cash"][number];
type ClientBooking = DesktopClientWorkspaceResponse["bookings"][number];

export interface ClientFinishedBonusesListProps {
  bonuses: readonly DesktopClientBonus[];
  expandedPanel: string;
  onTogglePanel: (panelId: string) => void;
  onUseSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onReactivateSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onUseCredit: (bonus: DesktopClientBonus) => void;
  onCompletePay: (bonus: DesktopClientBonus) => void;
  onDeleteWithCash: (bonus: DesktopClientBonus) => void;
}

export function ClientFinishedBonusesList(props: ClientFinishedBonusesListProps) {
  return (
    <Show
      when={props.bonuses.length > 0}
      fallback={
        <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
          No hay bonos acabados o caducados.
        </div>
      }
    >
      <div class="space-y-2">
        <For each={props.bonuses}>
          {(bonus) => (
            <ClientBonusCard
              bonus={bonus}
              mutedStyle
              expanded={props.expandedPanel === bonus.id}
              onToggle={() => props.onTogglePanel(bonus.id)}
              onUseSession={props.onUseSession}
              onReactivateSession={props.onReactivateSession}
              onUseCredit={props.onUseCredit}
              onCompletePay={props.onCompletePay}
              onDeleteWithCash={props.onDeleteWithCash}
            />
          )}
        </For>
      </div>
    </Show>
  );
}

export function ClientOnlineOrdersList(props: { orders: readonly DesktopClientOrder[] }) {
  return (
    <Show
      when={props.orders.length > 0}
      fallback={
        <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
          No hay compras online registradas.
        </div>
      }
    >
      <div class="space-y-2">
        <For each={props.orders}>
          {(order) => (
            <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 shadow-xs">
              <div class="flex items-center justify-between gap-2 text-xs font-semibold text-stone-900">
                <span>
                  {order.timestamp ? formatTimestampLong(order.timestamp) : order.created || "—"}
                </span>
                <span class="tabular-nums">{formatCurrencyEur(order.amountEur)}</span>
              </div>
              <div class="mt-1.5 space-y-1 pl-4 text-xs text-stone-600">
                <For each={order.cartItems}>
                  {(item) => (
                    <div class="flex items-center justify-between gap-2">
                      <span>{item.title}</span>
                      <Show when={item.used}>
                        <span class="text-stone-500">
                          usado
                          <Show when={item.timestamp}>
                            {" "}
                            ({formatTimestampLong(item.timestamp!)})
                          </Show>
                        </span>
                      </Show>
                    </div>
                  )}
                </For>
                <For each={order.gifts}>
                  {(gift) => (
                    <div class="flex items-center justify-between gap-2">
                      <span>REGALO PARA: {gift.name}</span>
                      <Show when={gift.used}>
                        <span class="text-stone-500">
                          usado
                          <Show when={gift.usedAt}> ({formatTimestampShort(gift.usedAt!)})</Show>
                        </span>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}

export function ClientCashMovementsList(props: {
  movements: readonly ClientCashMovement[];
  isMultipleCenter: boolean;
}) {
  return (
    <Show
      when={props.movements.length > 0}
      fallback={
        <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
          No hay movimientos de caja para este cliente.
        </div>
      }
    >
      <div class="space-y-1.5">
        <For each={props.movements}>
          {(item) => (
            <div class="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
              <span class="w-40 shrink-0 text-xs text-stone-500">
                {formatTimestampShort(item.date)}
              </span>
              <span class="min-w-0 flex-1 text-xs font-medium text-stone-900">
                {item.description}
              </span>
              <div class="shrink-0 text-right">
                <div
                  class={`text-xs font-semibold tabular-nums ${
                    item.amount < 0 ? "text-rose-700" : "text-stone-900"
                  }`}
                >
                  {formatCurrencyEur(item.amount)}
                </div>
                <div class="text-[10px] font-medium text-stone-500 uppercase">
                  {item.type}
                  <Show when={props.isMultipleCenter && item.user}> [{item.user}]</Show>
                </div>
              </div>
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}

export function ClientPastBookingsList(props: { bookings: readonly ClientBooking[] }) {
  return (
    <Show
      when={props.bookings.length > 0}
      fallback={
        <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
          No hay citas pasadas registradas.
        </div>
      }
    >
      <div class="space-y-1.5">
        <For each={props.bookings}>
          {(booking) => (
            <div class="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
              <span class="w-40 shrink-0 text-xs text-stone-500">
                {formatTimestampShort(booking.start)}
              </span>
              <span class="min-w-0 flex-1 text-xs font-medium text-stone-900">
                {booking.summary}
              </span>
              <span class="shrink-0 text-right text-xs text-stone-600">
                {[booking.centerLabel, booking.workerFullName].filter(Boolean).join(" - ") || "—"}
              </span>
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}
