import {
  DESKTOP_BUY_EXPIRATION_LABEL,
  DESKTOP_REACTIVATE_EXPIRED_CODE,
  type DesktopClientBonus,
  type DesktopClientBonusTreatmentItem,
  type DesktopClientCashItem,
  type DesktopClientOrder,
  type DesktopClientOrderActiveCartEntry,
  type DesktopClientOrderActiveTreatmentGroup,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";
import { PromptCodeDialog } from "./ClientActionDialogs";
import { ClientBonusCard } from "./ClientBonusCard";
import { formatCurrencyEur, formatLongSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

function formatOrderLongDate(order: DesktopClientOrder): string {
  const ts = order.timestamp || (order.created ? Date.parse(order.created) : 0);
  if (!ts || !Number.isFinite(ts)) return order.created || "—";
  return formatLongSpanishDate(getMadridDateTimeParts(ts).dateStr);
}

export interface ClientBonusesTabProps {
  todayCash: readonly DesktopClientCashItem[];
  activeOrders: readonly DesktopClientOrder[];
  activeBonuses: readonly DesktopClientBonus[];
  expandedPanel: string;
  onTogglePanel: (panelId: string) => void;
  onUseSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onReactivateSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onUseCredit: (bonus: DesktopClientBonus) => void;
  onCompletePay: (bonus: DesktopClientBonus) => void;
  onDeleteWithCash: (bonus: DesktopClientBonus) => void;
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

/** Tab 1 (`BONOS ACTIVOS`): Today's purchases, unused online purchases, and active bonuses. */
export function ClientBonusesTab(props: ClientBonusesTabProps) {
  const [reopenedOrderIds, setReopenedOrderIds] = createSignal<Set<string>>(new Set());
  const [reopenTargetOrderId, setReopenTargetOrderId] = createSignal<string | null>(null);
  const [reopenError, setReopenError] = createSignal<string | null>(null);

  const isOrderLockedExpired = (order: DesktopClientOrder) =>
    order.expired && !reopenedOrderIds().has(order.id);

  return (
    <div class="space-y-2.5">
      {/* Purchased today */}
      <Show when={props.todayCash.length > 0}>
        <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 shadow-xs">
          <h3 class="text-xs font-semibold tracking-wide text-[#56ab29] uppercase">
            COMPRADO HOY:
          </h3>
          <div class="mt-1.5 space-y-1">
            <For each={props.todayCash}>
              {(cash) => {
                const hasBonus = () => cash.cart.some((c) => c.startsWith("TAR-"));
                const hasTrt = () => cash.cart.some((c) => c.startsWith("TRT-"));
                const hasProd = () => cash.cart.some((c) => c.startsWith("PRD-"));
                return (
                  <div class="flex items-center gap-2 text-xs text-stone-800">
                    <span class="w-16 shrink-0 font-semibold tabular-nums">
                      {formatCurrencyEur(cash.amount)}
                    </span>
                    <span class="flex shrink-0 items-center gap-1 text-[10px] font-bold">
                      <span
                        class={`rounded px-1 py-0.5 ${
                          hasBonus() ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-300"
                        }`}
                      >
                        TAR
                      </span>
                      <span
                        class={`rounded px-1 py-0.5 ${
                          hasTrt() ? "bg-[#d3edc4] text-[#36671b]" : "bg-stone-100 text-stone-300"
                        }`}
                      >
                        TRT
                      </span>
                      <span
                        class={`rounded px-1 py-0.5 ${
                          hasProd() ? "bg-sky-100 text-sky-800" : "bg-stone-100 text-stone-300"
                        }`}
                      >
                        PRD
                      </span>
                    </span>
                    <span class="min-w-0 flex-1 truncate text-stone-700">{cash.description}</span>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* Unused online purchases */}
      <Show when={props.activeOrders.length > 0}>
        <div class="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
          <button
            type="button"
            aria-expanded={props.expandedPanel === "online"}
            onClick={() => props.onTogglePanel("online")}
            class="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-black/[0.03]"
          >
            <span class="text-sm font-medium text-stone-700">COMPRAS ONLINE NO USADAS</span>
            <div class="flex items-center gap-3">
              <span class="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700 tabular-nums">
                {props.activeOrders.length}
              </span>
              <span
                class={`text-xs text-stone-500 transition-transform ${
                  props.expandedPanel === "online" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              >
                ▾
              </span>
            </div>
          </button>

          <Show when={props.expandedPanel === "online"}>
            <div class="space-y-2 border-t border-stone-200/80 p-3">
              <For each={props.activeOrders}>
                {(order) => (
                  <div class="rounded-lg bg-stone-100 p-2.5">
                    <Show
                      when={!isOrderLockedExpired(order)}
                      fallback={
                        <div class="space-y-2 text-xs">
                          <p class="font-semibold text-rose-600 uppercase">
                            ESTA COMPRA ES MÁS ANTIGUA DE{" "}
                            {DESKTOP_BUY_EXPIRATION_LABEL.toUpperCase()}
                          </p>
                          <p class="text-stone-700">COMPRADO: {formatOrderLongDate(order)}</p>
                          <button
                            type="button"
                            onClick={() => {
                              setReopenError(null);
                              setReopenTargetOrderId(order.id);
                            }}
                            class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white uppercase hover:bg-[#499322]"
                          >
                            REACTIVAR
                          </button>
                        </div>
                      }
                    >
                      <div class="mb-2 flex items-center justify-between text-xs text-stone-600">
                        <span>{formatOrderLongDate(order)}</span>
                        <span class="font-semibold text-stone-900 tabular-nums">
                          {formatCurrencyEur(order.amountEur)}
                        </span>
                      </div>

                      <div class="space-y-1.5">
                        <For each={order.activeTreatmentGroups}>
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
                                      ? props.onUseOrderTreatment(order, group)
                                      : props.onConvertOrderTreatmentBonus(order, group)
                                  }
                                  class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322]"
                                >
                                  {group.unusedCount === 1 ? "USAR" : "CONVERTIR EN BONO"}
                                </button>
                              </Show>
                            </div>
                          )}
                        </For>

                        <For each={order.activeBonusAndProductItems}>
                          {(entry) => (
                            <div class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-stone-200/80 px-2.5 py-1.5 text-xs">
                              <div class="min-w-0 flex-1">
                                <div class="font-medium text-stone-900">{entry.title}</div>
                                <Show when={entry.kind === "product" && order.sendTo}>
                                  <div class="mt-0.5 text-[11px] text-stone-600">
                                    <Show when={order.sendTo!.isGift}>
                                      <span class="mr-1.5 font-semibold text-rose-600">
                                        ES UN REGALO ·
                                      </span>
                                    </Show>
                                    Enviar a: {order.sendTo!.name}, {order.sendTo!.address} (
                                    {order.sendTo!.city} {order.sendTo!.cap}) Tel:{" "}
                                    {order.sendTo!.tel}
                                  </div>
                                </Show>
                              </div>

                              <Show
                                when={entry.kind === "bonusCard"}
                                fallback={
                                  <button
                                    type="button"
                                    disabled={entry.used}
                                    onClick={() => props.onMarkProductSent(order, entry)}
                                    class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                                  >
                                    {entry.used ? "UTILIZADO" : "ENVIAR EL PRODUCTO"}
                                  </button>
                                }
                              >
                                <div class="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={entry.used}
                                    onClick={() => props.onConvertOrderBonusCard(order, entry)}
                                    class="cursor-pointer rounded-md bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                                  >
                                    {entry.used ? "UTILIZADO" : "CONVERTIR EN BONO"}
                                  </button>
                                  <Show when={!entry.used}>
                                    <button
                                      type="button"
                                      onClick={() => props.onGiftOrderBonusCard(order, entry)}
                                      class="cursor-pointer rounded-md border border-stone-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 uppercase hover:bg-stone-50"
                                    >
                                      CONVERTIR PARA OTRO CLIENTE
                                    </button>
                                  </Show>
                                </div>
                              </Show>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>

      {/* ACTIVE BONUSES */}
      <Show
        when={
          props.activeBonuses.length > 0 ||
          props.activeOrders.length > 0 ||
          props.todayCash.length > 0
        }
        fallback={
          <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
            Este cliente no tiene bonos activos.
          </div>
        }
      >
        <div class="space-y-2">
          <For each={props.activeBonuses}>
            {(bonus) => (
              <ClientBonusCard
                bonus={bonus}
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

      <PromptCodeDialog
        open={Boolean(reopenTargetOrderId())}
        title="Reactivar compra online caducada"
        message="Por favor ingresa el código para verlo:"
        error={reopenError()}
        onClose={() => setReopenTargetOrderId(null)}
        onSubmit={(code) => {
          const targetId = reopenTargetOrderId();
          if (!targetId) return;
          if (code === DESKTOP_REACTIVATE_EXPIRED_CODE) {
            setReopenedOrderIds((prev) => new Set([...prev, targetId]));
            setReopenTargetOrderId(null);
          } else {
            setReopenError("Código incorrecto.");
          }
        }}
      />
    </div>
  );
}
