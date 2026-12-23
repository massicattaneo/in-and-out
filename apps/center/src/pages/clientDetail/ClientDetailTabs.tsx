import type {
  DesktopClientBonus,
  DesktopClientOrder,
  DesktopClientWorkspaceResponse,
} from "@in-and-out/domain";
import { For, Match, Switch } from "solid-js";
import { ClientBonusesTab } from "../ClientBonusesTab";
import {
  ClientCashMovementsList,
  ClientFinishedBonusesList,
  ClientOnlineOrdersList,
  ClientPastBookingsList,
} from "./ClientHistoryLists";
import { CLIENT_TABS, type ClientTabKey } from "./clientDetailFormatting";
import type { ClientActionsController } from "./createClientActions";

export interface ClientDetailTabsProps {
  activeTab: ClientTabKey;
  inactiveClient: boolean;
  expandedPanel: string;
  todayCash: DesktopClientWorkspaceResponse["cash"];
  activeOrders: DesktopClientOrder[];
  activeBonuses: DesktopClientBonus[];
  finishedBonuses: DesktopClientBonus[];
  allOrders: DesktopClientOrder[];
  allCash: DesktopClientWorkspaceResponse["cash"];
  isMultipleCenter: boolean;
  pastBookings: DesktopClientWorkspaceResponse["bookings"];
  actions: ClientActionsController;
  onSelectTab: (tab: ClientTabKey) => void;
  onTogglePanel: (panelId: string) => void;
}

export function ClientDetailTabs(props: ClientDetailTabsProps) {
  return (
    <>
      <div
        role="tablist"
        aria-label="Secciones del cliente"
        class="flex flex-wrap items-center gap-1 border-b border-stone-300/80 px-1"
      >
        <For each={CLIENT_TABS}>
          {(tab) => {
            const isActive = () => props.activeTab === tab.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isActive()}
                onClick={() => props.onSelectTab(tab.id)}
                class={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold tracking-wide uppercase transition ${
                  isActive()
                    ? "border-[#56ab29] text-[#56ab29]"
                    : "border-transparent text-[#56ab29]/80 hover:text-[#36671b]"
                }`}
              >
                {tab.label}
              </button>
            );
          }}
        </For>
      </div>

      <div
        class={
          props.inactiveClient && props.activeTab === "bonos-activos"
            ? "pointer-events-none opacity-60"
            : ""
        }
      >
        <Switch>
          <Match when={props.activeTab === "bonos-activos"}>
            <ClientBonusesTab
              todayCash={props.todayCash}
              activeOrders={props.activeOrders}
              activeBonuses={props.activeBonuses}
              expandedPanel={props.expandedPanel}
              onTogglePanel={props.onTogglePanel}
              onUseSession={props.actions.bonusHandlers.onUseSession}
              onReactivateSession={props.actions.bonusHandlers.onReactivateSession}
              onUseCredit={props.actions.bonusHandlers.onUseCredit}
              onCompletePay={props.actions.bonusHandlers.onCompletePay}
              onDeleteWithCash={props.actions.bonusHandlers.onDeleteWithCash}
              onUseOrderTreatment={props.actions.orderHandlers.onUseOrderTreatment}
              onConvertOrderTreatmentBonus={
                props.actions.orderHandlers.onConvertOrderTreatmentBonus
              }
              onConvertOrderBonusCard={props.actions.orderHandlers.onConvertOrderBonusCard}
              onGiftOrderBonusCard={props.actions.orderHandlers.onGiftOrderBonusCard}
              onMarkProductSent={props.actions.orderHandlers.onMarkProductSent}
            />
          </Match>

          <Match when={props.activeTab === "bonos-acabados"}>
            <ClientFinishedBonusesList
              bonuses={props.finishedBonuses}
              expandedPanel={props.expandedPanel}
              onTogglePanel={props.onTogglePanel}
              onUseSession={props.actions.bonusHandlers.onUseSession}
              onReactivateSession={props.actions.bonusHandlers.onReactivateSession}
              onUseCredit={props.actions.bonusHandlers.onUseCredit}
              onCompletePay={props.actions.bonusHandlers.onCompletePay}
              onDeleteWithCash={props.actions.bonusHandlers.onDeleteWithCash}
            />
          </Match>

          <Match when={props.activeTab === "online"}>
            <ClientOnlineOrdersList orders={props.allOrders} />
          </Match>

          <Match when={props.activeTab === "caja"}>
            <ClientCashMovementsList
              movements={props.allCash}
              isMultipleCenter={props.isMultipleCenter}
            />
          </Match>

          <Match when={props.activeTab === "historico-citas"}>
            <ClientPastBookingsList bookings={props.pastBookings} />
          </Match>
        </Switch>
      </div>
    </>
  );
}
