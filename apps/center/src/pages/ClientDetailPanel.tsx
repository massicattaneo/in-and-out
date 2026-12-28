import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCatalogFinderItem, DesktopClientDetail } from "@in-and-out/domain";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, Show } from "solid-js";
import { ClientCartPanel } from "./ClientCartPanel";
import { ClientFinderSidebar } from "./ClientFinderSidebar";
import type { ClientSaleModalConfig } from "./ClientSaleModal";
import { ClientDetailModals } from "./clientDetail/ClientDetailModals";
import { ClientDetailTabs } from "./clientDetail/ClientDetailTabs";
import { ClientDetailToolbar } from "./clientDetail/ClientDetailToolbar";
import { ClientProfileCard, ClientUpcomingBookingsBanner } from "./clientDetail/ClientProfileCard";
import {
  buildCartSaleConfig,
  buildCatalogSaleConfig,
  buildCustomBonusSaleConfig,
  isCartCatalogItem,
  type ClientTabKey,
} from "./clientDetail/clientDetailFormatting";
import {
  createClientActions,
  type ClientActionsController,
} from "./clientDetail/createClientActions";
import { createClientWorkspace } from "./clientDetail/createClientWorkspace";

export interface ClientDetailPanelProps {
  clientId: string;
  desktopClient: DesktopApiClient;
  isWorker?: boolean;
  onBack: () => void;
  onClientUpdated?: (updated: DesktopClientDetail) => void;
}

type ClientWorkspaceState = ReturnType<typeof createClientWorkspace>;

interface ClientDetailLoadErrorProps {
  error: string | null;
  onRetry: () => void;
}

function ClientDetailLoadError(props: ClientDetailLoadErrorProps) {
  return (
    <Show when={props.error}>
      {(err) => (
        <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <div class="flex items-center justify-between gap-3">
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}
    </Show>
  );
}

interface ClientDetailWorkspaceContentProps {
  detail: DesktopClientDetail;
  isWorker?: boolean;
  record: ClientWorkspaceState;
  actions: ClientActionsController;
  cartItems: readonly DesktopCatalogFinderItem[];
  activeTab: ClientTabKey;
  expandedPanel: string;
  onRemoveCartItemAt: (idx: number) => void;
  onClearCart: () => void;
  onCreateCustomBonus: () => void;
  onConfirmPurchase: () => void;
  onSelectTab: (tab: ClientTabKey) => void;
  onTogglePanel: (panelId: string) => void;
  onFinderItemAction: (item: DesktopCatalogFinderItem) => void;
}

function ClientDetailWorkspaceContent(props: ClientDetailWorkspaceContentProps) {
  return (
    <div class="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
      <div class="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        <ClientProfileCard detail={props.detail} isWorker={props.isWorker} />
        <ClientUpcomingBookingsBanner bookings={props.record.sections.futureBookings()} />
        <ClientCartPanel
          items={props.cartItems}
          onRemoveAt={(idx) => props.onRemoveCartItemAt(idx)}
          onClear={() => props.onClearCart()}
          onCreateCustomBonus={() => props.onCreateCustomBonus()}
          onConfirmPurchase={() => props.onConfirmPurchase()}
        />
        <ClientDetailTabs
          activeTab={props.activeTab}
          inactiveClient={props.detail.inactive}
          expandedPanel={props.expandedPanel}
          todayCash={props.record.sections.todayCash()}
          activeOrders={props.record.sections.activeOrders()}
          activeBonuses={props.record.sections.activeBonuses()}
          finishedBonuses={props.record.sections.finishedBonuses()}
          allOrders={props.record.workspace()?.orders ?? []}
          allCash={props.record.workspace()?.cash ?? []}
          isMultipleCenter={Boolean(props.record.workspace()?.isMultipleCenter)}
          pastBookings={props.record.sections.pastBookings()}
          actions={props.actions}
          onSelectTab={(tab) => props.onSelectTab(tab)}
          onTogglePanel={(panelId) => props.onTogglePanel(panelId)}
        />
      </div>

      <Show when={!props.detail.inactive}>
        <ClientFinderSidebar
          items={props.record.catalogItems()}
          onItemAction={(item) => props.onFinderItemAction(item)}
        />
      </Show>
    </div>
  );
}

export function ClientDetailPanel(props: ClientDetailPanelProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams<{ q?: string }>();
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [editOpen, setEditOpen] = createSignal(false);
  const [cashModalOpen, setCashModalOpen] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal<ClientTabKey>("bonos-activos");
  const [expandedPanel, setExpandedPanel] = createSignal<string>("");
  const [cartItems, setCartItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [saleModalConfig, setSaleModalConfig] = createSignal<ClientSaleModalConfig | null>(null);

  const record = createClientWorkspace({
    getDesktopClient: () => props.desktopClient,
    getClientId: () => props.clientId,
  });

  const actions = createClientActions({
    getDesktopClient: () => props.desktopClient,
    client: record.client,
    setClient: record.setClient,
    clearCart: () => setCartItems([]),
    refreshWorkspace: record.refreshWorkspace,
    onClientUpdated: (updated) => props.onClientUpdated?.(updated),
    navigateToClient: (clientId) => navigate(`/clientes/${encodeURIComponent(clientId)}`),
  });

  createEffect(() => {
    setEditOpen(false);
    setCashModalOpen(false);
    setActiveTab("bonos-activos");
    setExpandedPanel("");
    setCartItems([]);
    setSaleModalConfig(null);
    void record.loadClientAndWorkspace(props.clientId);
  });

  const handleFinderItemAction = (item: DesktopCatalogFinderItem) => {
    if (isCartCatalogItem(item)) {
      setCartItems((prev) => [...prev, item]);
      return;
    }
    setSaleModalConfig(buildCatalogSaleConfig(item));
  };

  const togglePanel = (panelId: string) => {
    setExpandedPanel((prev) => (prev === panelId ? "" : panelId));
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <ClientDetailToolbar
        client={record.client()}
        hasEditableCenters={(record.workspace()?.editableCenters.length ?? 0) > 0}
        isWorker={props.isWorker}
        onBack={() => props.onBack()}
        onOpenCashModal={() => setCashModalOpen(true)}
        onOpenBills={() =>
          navigate(`/clientes/${encodeURIComponent(props.clientId)}/facturas${querySuffix()}`)
        }
        onOpenCommunications={() =>
          navigate(`/clientes/${encodeURIComponent(props.clientId)}/comunicaciones${querySuffix()}`)
        }
        onOpenEdit={() => setEditOpen(true)}
        onDeleteClient={actions.onDeleteClient}
      />

      <div class="flex min-h-0 flex-1 flex-col">
        <Show
          when={!record.loading()}
          fallback={
            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-xs text-stone-500 shadow-xs">
              Cargando ficha del cliente...
            </div>
          }
        >
          <ClientDetailLoadError
            error={record.error()}
            onRetry={() => void record.loadClientAndWorkspace(props.clientId)}
          />

          <Show when={record.client()}>
            {(detail) => (
              <ClientDetailWorkspaceContent
                detail={detail()}
                isWorker={props.isWorker}
                record={record}
                actions={actions}
                cartItems={cartItems()}
                activeTab={activeTab()}
                expandedPanel={expandedPanel()}
                onRemoveCartItemAt={(idx) =>
                  setCartItems((prev) => prev.filter((_, i) => i !== idx))
                }
                onClearCart={() => setCartItems([])}
                onCreateCustomBonus={() =>
                  setSaleModalConfig(buildCustomBonusSaleConfig(cartItems()))
                }
                onConfirmPurchase={() => setSaleModalConfig(buildCartSaleConfig(cartItems()))}
                onSelectTab={setActiveTab}
                onTogglePanel={togglePanel}
                onFinderItemAction={handleFinderItemAction}
              />
            )}
          </Show>
        </Show>
      </div>

      <ClientDetailModals
        clientId={props.clientId}
        client={record.client()}
        editableCenters={record.workspace()?.editableCenters ?? []}
        desktopClient={props.desktopClient}
        editOpen={editOpen()}
        cashModalOpen={cashModalOpen()}
        saleModalConfig={saleModalConfig()}
        actions={actions}
        onCloseEdit={() => setEditOpen(false)}
        onClientSaved={(updated) => {
          record.setClient(updated);
          setEditOpen(false);
          props.onClientUpdated?.(updated);
        }}
        onCloseCashModal={() => setCashModalOpen(false)}
        onCashSaved={() => {
          setCashModalOpen(false);
          void record.refreshWorkspace();
        }}
        onCloseSaleModal={() => setSaleModalConfig(null)}
        onSaleCompleted={(clearedCart) => {
          setSaleModalConfig(null);
          if (clearedCart) setCartItems([]);
          void record.refreshWorkspace();
        }}
      />
    </div>
  );
}
