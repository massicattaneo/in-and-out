import {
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
import { ClientOnlineOrdersSection } from "./ClientOnlineOrdersSection";
import { formatCurrencyEur } from "./cashDateUtils";

function PurchasedTodayCard(props: { todayCash: readonly DesktopClientCashItem[] }) {
  return (
    <Show when={props.todayCash.length > 0}>
      <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 shadow-xs">
        <h3 class="text-xs font-semibold tracking-wide text-[#56ab29] uppercase">COMPRADO HOY:</h3>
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
  );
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

  return (
    <div class="space-y-2.5">
      <PurchasedTodayCard todayCash={props.todayCash} />

      <ClientOnlineOrdersSection
        activeOrders={props.activeOrders}
        expanded={props.expandedPanel === "online"}
        reopenedOrderIds={reopenedOrderIds()}
        onToggle={() => props.onTogglePanel("online")}
        onRequestReopen={(orderId) => {
          setReopenError(null);
          setReopenTargetOrderId(orderId);
        }}
        onUseOrderTreatment={props.onUseOrderTreatment}
        onConvertOrderTreatmentBonus={props.onConvertOrderTreatmentBonus}
        onConvertOrderBonusCard={props.onConvertOrderBonusCard}
        onGiftOrderBonusCard={props.onGiftOrderBonusCard}
        onMarkProductSent={props.onMarkProductSent}
      />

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
