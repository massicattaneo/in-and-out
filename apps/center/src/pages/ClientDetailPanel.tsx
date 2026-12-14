import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  formatThousands,
  type DesktopCatalogFinderItem,
  type DesktopClientBonus,
  type DesktopClientBonusTreatmentItem,
  type DesktopClientDetail,
  type DesktopClientOrder,
  type DesktopClientOrderActiveCartEntry,
  type DesktopClientOrderActiveTreatmentGroup,
  type DesktopClientWorkspaceResponse,
} from "@in-and-out/domain";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { CashEntryModal } from "./CashEntryModal";
import {
  CompletePayBonusModal,
  ConfirmActionDialog,
  GiftOrderToClientModal,
  PromptCodeDialog,
  UseCreditBonusModal,
} from "./ClientActionDialogs";
import { ClientBonusCard } from "./ClientBonusCard";
import { ClientBonusesTab } from "./ClientBonusesTab";
import { ClientCartPanel } from "./ClientCartPanel";
import { ClientFinderSidebar } from "./ClientFinderSidebar";
import { ClientFormModal } from "./ClientFormModal";
import { ClientSaleModal, type ClientSaleModalConfig } from "./ClientSaleModal";
import {
  formatCurrencyEur,
  formatLongSpanishDate,
  formatShortSpanishDate,
  getMadridDateTimeParts,
} from "./cashDateUtils";

type ClientTabKey = "bonos-activos" | "bonos-acabados" | "online" | "caja" | "historico-citas";

const CLIENT_TABS: readonly { id: ClientTabKey; label: string }[] = [
  { id: "bonos-activos", label: "BONOS ACTIVOS" },
  { id: "bonos-acabados", label: "BONOS ACABADOS" },
  { id: "online", label: "ONLINE" },
  { id: "caja", label: "CAJA" },
  { id: "historico-citas", label: "HISTORICO CITAS" },
];

function formatPhone(raw: string): string {
  return formatThousands(raw, " ");
}

const compactSpanishDateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatCompactDate(timestampMs: number | null): string {
  if (!timestampMs) return "—";
  return compactSpanishDateFormatter.format(new Date(timestampMs));
}

function formatTsShort(timestampMs: number): string {
  return formatShortSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function formatTsLong(timestampMs: number): string {
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function formatBookingFutureWhen(startMs: number, endMs: number): string {
  const startParts = getMadridDateTimeParts(startMs);
  const endParts = getMadridDateTimeParts(endMs);
  return `${formatShortSpanishDate(startParts.dateStr)} · ${startParts.timeStr} - ${endParts.timeStr}`;
}

export interface ClientDetailPanelProps {
  clientId: string;
  desktopClient: DesktopApiClient;
  isWorker?: boolean;
  onBack: () => void;
  onClientUpdated?: (updated: DesktopClientDetail) => void;
}

export function ClientDetailPanel(props: ClientDetailPanelProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams<{ q?: string }>();
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [workspace, setWorkspace] = createSignal<DesktopClientWorkspaceResponse | null>(null);
  const [catalogItems, setCatalogItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  const [editOpen, setEditOpen] = createSignal(false);
  const [cashModalOpen, setCashModalOpen] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal<ClientTabKey>("bonos-activos");
  const [expandedPanel, setExpandedPanel] = createSignal<string>("");
  const [cartItems, setCartItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [saleModalConfig, setSaleModalConfig] = createSignal<ClientSaleModalConfig | null>(null);

  const [confirmState, setConfirmState] = createSignal<{
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    action: () => Promise<void>;
  } | null>(null);
  const [promptState, setPromptState] = createSignal<{
    title: string;
    message: string;
    action: (code: string) => Promise<void>;
  } | null>(null);
  const [payBonusTarget, setPayBonusTarget] = createSignal<DesktopClientBonus | null>(null);
  const [creditBonusTarget, setCreditBonusTarget] = createSignal<DesktopClientBonus | null>(null);
  const [giftTarget, setGiftTarget] = createSignal<{
    order: DesktopClientOrder;
    entry: DesktopClientOrderActiveCartEntry;
  } | null>(null);

  const [actionBusy, setActionBusy] = createSignal(false);
  const [actionError, setActionError] = createSignal<string | null>(null);

  let requestSeq = 0;

  const loadClientAndWorkspace = async (id: string) => {
    const seq = ++requestSeq;
    setLoading(true);
    setError(null);
    try {
      const [detail, ws, catalog] = await Promise.all([
        props.desktopClient.clients.byId.query({ id }),
        props.desktopClient.clients.workspace.query({ id }),
        props.desktopClient.clients.catalog.query(),
      ]);
      if (seq !== requestSeq) return;
      setClient(detail);
      setWorkspace(ws);
      setCatalogItems(catalog.items);
    } catch (err) {
      if (seq !== requestSeq) return;
      setClient(null);
      setWorkspace(null);
      setError(err instanceof Error ? err.message : "No se pudo cargar la ficha del cliente");
    } finally {
      if (seq === requestSeq) {
        setLoading(false);
      }
    }
  };

  const refreshWorkspace = async () => {
    try {
      const ws = await props.desktopClient.clients.workspace.query({ id: props.clientId });
      setWorkspace(ws);
    } catch {
      // Keep existing workspace state if background refresh fails
    }
  };

  createEffect(() => {
    setEditOpen(false);
    setCashModalOpen(false);
    setActiveTab("bonos-activos");
    setExpandedPanel("");
    setCartItems([]);
    setSaleModalConfig(null);
    void loadClientAndWorkspace(props.clientId);
  });

  const handleFinderItemAction = (item: DesktopCatalogFinderItem) => {
    if (item.type === "treatments" || item.type === "products") {
      setCartItems((prev) => [...prev, item]);
      return;
    }
    if (item.type === "promotions") {
      setSaleModalConfig({
        kind: "promo",
        title: item.label,
        price: item.price,
        cart: item.cart,
      });
      return;
    }
    if (item.credit > 0) {
      setSaleModalConfig({
        kind: "creditBonus",
        defaultTitle: item.label || "Tarjeta regalo",
      });
      return;
    }
    const expandedTreatments = item.treatments.flatMap((t) =>
      new Array<string>(t.quantity).fill(t.id),
    );
    setSaleModalConfig({
      kind: "bonusCard",
      title: item.label,
      price: item.price,
      cart: item.cart,
      treatments: expandedTreatments,
      customTitleEditable: false,
    });
  };

  const runAction = async (fn: () => Promise<unknown>, onSuccessClose: () => void) => {
    if (actionBusy()) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await fn();
      onSuccessClose();
      await refreshWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Error al ejecutar la acción.");
    } finally {
      setActionBusy(false);
    }
  };

  const togglePanel = (panelId: string) => {
    setExpandedPanel((prev) => (prev === panelId ? "" : panelId));
  };

  const futureBookings = createMemo(() =>
    (workspace()?.bookings ?? []).filter((b) => b.isFuture).sort((a, b) => a.start - b.start),
  );
  const pastBookings = createMemo(() =>
    (workspace()?.bookings ?? []).filter((b) => !b.isFuture).sort((a, b) => b.start - a.start),
  );
  const todayCash = createMemo(() => (workspace()?.cash ?? []).filter((c) => c.isToday));
  const activeOrders = createMemo(() =>
    (workspace()?.orders ?? []).filter((o) => o.hasUnusedItems),
  );
  const activeBonuses = createMemo(() =>
    (workspace()?.bonuses ?? []).filter((b) => !b.finished && !b.expired),
  );
  const finishedBonuses = createMemo(() =>
    (workspace()?.bonuses ?? []).filter((b) => b.finished || b.expired),
  );

  const handleUseSession = (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => {
    setActionError(null);
    setConfirmState({
      title: "Confirma",
      message: `¿Quieres utilizar la sesión de "${item.title}"?`,
      action: async () => {
        await props.desktopClient.clients.useBonusSession.mutate({
          bonusId: bonus.id,
          treatmentId: item.treatmentId,
        });
      },
    });
  };

  const handleReactivateSession = (
    bonus: DesktopClientBonus,
    item: DesktopClientBonusTreatmentItem,
  ) => {
    setActionError(null);
    setPromptState({
      title: "Confirma",
      message: `¿Quieres reactivar la sesión de "${item.title}"? Introduce el código:`,
      action: async (code) => {
        await props.desktopClient.clients.reactivateBonusSession.mutate({
          bonusId: bonus.id,
          treatmentId: item.treatmentId,
          code,
        });
      },
    });
  };

  const handleDeleteWithCash = (bonus: DesktopClientBonus) => {
    setActionError(null);
    setConfirmState({
      title: "¿Eliminar el bono?",
      message: `¿Estás seguro que quieres eliminar el bono "${bonus.title}" creado ${formatTsLong(
        bonus.created,
      )}?`,
      confirmLabel: "Eliminar bono y caja",
      danger: true,
      action: async () => {
        await props.desktopClient.clients.deleteBonusWithCash.mutate({ bonusId: bonus.id });
      },
    });
  };

  const handleUseOrderTreatment = (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => {
    setActionError(null);
    setConfirmState({
      title: "¿Usar compra online?",
      message: `Estás usando el tratamiento "${group.title}". ¿Quieres continuar?`,
      action: async () => {
        await props.desktopClient.clients.useOrderTreatment.mutate({
          orderId: order.id,
          treatmentId: group.treatmentId,
        });
      },
    });
  };

  const handleConvertOrderTreatmentBonus = (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => {
    setActionError(null);
    setConfirmState({
      title: "¿Usar compra online?",
      message: `Los ${group.unusedCount} tratamientos serán convertidos en un bono. ¿Quieres continuar?`,
      action: async () => {
        await props.desktopClient.clients.convertOrderTreatmentBonus.mutate({
          orderId: order.id,
          treatmentId: group.treatmentId,
        });
      },
    });
  };

  const handleConvertOrderBonusCard = (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => {
    setActionError(null);
    setConfirmState({
      title: "Usar compra online",
      message: `El bono "${entry.title}" será convertido. ¿Quieres continuar?`,
      action: async () => {
        await props.desktopClient.clients.convertOrderBonusCard.mutate({
          orderId: order.id,
          cartIndex: entry.index,
        });
      },
    });
  };

  const handleMarkProductSent = (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => {
    setActionError(null);
    setConfirmState({
      title: "¿Usar compra online?",
      message: `Has enviado el producto "${entry.title}". ¿Quieres continuar?`,
      action: async () => {
        await props.desktopClient.clients.markOrderProductSent.mutate({
          orderId: order.id,
          cartIndex: entry.index,
        });
      },
    });
  };

  const handleDeleteClient = () => {
    const current = client();
    if (!current || current.inactive) return;
    const fullName = [current.name, current.surname].filter(Boolean).join(" ").trim();
    setActionError(null);
    setConfirmState({
      title: "¿Eliminar el cliente?",
      message: `¿Estás seguro que quieres eliminar el cliente "${fullName}"?`,
      confirmLabel: "Eliminar",
      danger: true,
      action: async () => {
        const deleted = await props.desktopClient.clients.delete.mutate({ id: current.id });
        setClient(deleted);
        setCartItems([]);
        props.onClientUpdated?.(deleted);
      },
    });
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => props.onBack()}
          class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
        >
          <span aria-hidden="true">←</span>
          <span>Citas de hoy</span>
        </button>

        <div class="flex items-center gap-2">
          <Show when={client()?.inactive}>
            <span class="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
              Cliente eliminado
            </span>
          </Show>
          <Show
            when={client() && (workspace()?.editableCenters.length ?? 0) > 0 && !client()?.inactive}
          >
            <button
              type="button"
              onClick={() => setCashModalOpen(true)}
              class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <span>+ Caja</span>
            </button>
          </Show>
          <Show when={client() && !props.isWorker}>
            <button
              type="button"
              onClick={() =>
                navigate(`/clientes/${encodeURIComponent(props.clientId)}/facturas${querySuffix()}`)
              }
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                class="h-3.5 w-3.5 text-stone-500"
              >
                <path
                  fill-rule="evenodd"
                  d="M4.5 2A1.5 1.5 0 0 0 3 3.5v13A1.5 1.5 0 0 0 4.5 18h11a1.5 1.5 0 0 0 1.5-1.5V7.621a1.5 1.5 0 0 0-.44-1.06l-4.12-4.122A1.5 1.5 0 0 0 11.378 2H4.5Zm2.25 8.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z"
                  clip-rule="evenodd"
                />
              </svg>
              <span>Facturas</span>
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/clientes/${encodeURIComponent(props.clientId)}/comunicaciones${querySuffix()}`,
                )
              }
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                class="h-3.5 w-3.5 text-stone-500"
              >
                <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
                <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
              </svg>
              <span>Comunicaciones</span>
            </button>
          </Show>
          <Show when={client()}>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-3.5 w-3.5 text-stone-500"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
              </svg>
              <span>Editar</span>
            </button>
          </Show>
          <Show when={client() && !client()?.inactive && !props.isWorker}>
            <button
              type="button"
              onClick={handleDeleteClient}
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
            >
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
                class="h-3.5 w-3.5 text-rose-600"
              >
                <path
                  fill-rule="evenodd"
                  d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
                  clip-rule="evenodd"
                />
              </svg>
              <span>Eliminar</span>
            </button>
          </Show>
        </div>
      </div>

      <div class="flex min-h-0 flex-1 flex-col">
        <Show
          when={!loading()}
          fallback={
            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-3 text-xs text-stone-500 shadow-xs">
              Cargando ficha del cliente...
            </div>
          }
        >
          <Show when={error()}>
            {(err) => (
              <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                <div class="flex items-center justify-between gap-3">
                  <span>{err()}</span>
                  <button
                    type="button"
                    onClick={() => void loadClientAndWorkspace(props.clientId)}
                    class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            )}
          </Show>

          <Show when={client()}>
            {(detail) => (
              <div class="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
                <div class="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
                  <section
                    aria-label="Información básica del cliente"
                    class={`rounded-xl border px-4 py-3 shadow-xs ${
                      detail().inactive
                        ? "border-stone-300 bg-stone-200/80"
                        : "border-stone-200/80 bg-white"
                    }`}
                  >
                    <div class="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <h1 class="text-base font-semibold text-stone-900 capitalize">
                            {detail().name.toLowerCase()} {detail().surname.toLowerCase()}
                          </h1>
                          <span
                            class={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              detail().wantsNewsletter
                                ? "bg-[#d3edc4] text-[#36671b]"
                                : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            {detail().wantsNewsletter ? "Newsletter: Sí" : "Newsletter: No"}
                          </span>
                        </div>

                        <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-700">
                          <span class="inline-flex items-center gap-1 font-medium text-stone-900 tabular-nums">
                            <svg
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              aria-hidden="true"
                              class="h-3.5 w-3.5 text-stone-400"
                            >
                              <path
                                fill-rule="evenodd"
                                d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 15.352V16.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z"
                                clip-rule="evenodd"
                              />
                            </svg>
                            {detail().tel ? formatPhone(detail().tel) : "Sin teléfono"}
                          </span>

                          <span class="inline-flex min-w-0 items-center gap-1">
                            <svg
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              aria-hidden="true"
                              class="h-3.5 w-3.5 shrink-0 text-stone-400"
                            >
                              <path d="M3 4a2 2 0 0 0-2 2v1.161l8.441 4.221a1.25 1.25 0 0 0 1.118 0L19 7.162V6a2 2 0 0 0-2-2H3Z" />
                              <path d="m19 8.839-7.77 3.885a2.75 2.75 0 0 1-2.46 0L1 8.839V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.839Z" />
                            </svg>
                            <Show
                              when={detail().email}
                              fallback={<span class="text-stone-400">Sin email</span>}
                            >
                              <a
                                href={`mailto:${detail().email}`}
                                class="truncate font-medium text-[#36671b] underline-offset-2 hover:underline"
                              >
                                {detail().email}
                              </a>
                            </Show>
                          </span>
                        </div>
                      </div>

                      <Show when={detail().notes && !detail().inactive}>
                        <div class="max-h-16 w-full shrink-0 overflow-y-auto rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] leading-snug text-amber-950 lg:w-64">
                          <span class="font-semibold tracking-wider text-amber-900 uppercase">
                            Notas:{" "}
                          </span>
                          <span class="whitespace-pre-wrap">{detail().notes}</span>
                        </div>
                      </Show>
                    </div>

                    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-stone-100 pt-2 text-[11px] text-stone-500">
                      <span>
                        <strong class="font-medium text-stone-600">Alta:</strong>{" "}
                        {detail().user || "—"} · {formatCompactDate(detail().created)}
                      </span>
                      <Show when={detail().lastVisited}>
                        <span>
                          <strong class="font-medium text-stone-600">Última visita:</strong>{" "}
                          {detail().lastVisitedCenterLabel ?? "—"},{" "}
                          {formatCompactDate(detail().lastVisited)}
                        </span>
                      </Show>
                      <Show when={detail().lastActionOnline}>
                        <span>
                          <strong class="font-medium text-stone-600">Acceso online:</strong>{" "}
                          {formatCompactDate(detail().lastActionOnline)}
                        </span>
                      </Show>
                    </div>

                    <Show when={detail().stats}>
                      {(st) => {
                        const tierMeta = () => {
                          switch (st().tier) {
                            case "vip":
                              return {
                                label: "Clienta VIP",
                                cls: "bg-stone-900 text-amber-300 border-stone-900",
                              };
                            case "frequent":
                              return {
                                label: "Frecuente",
                                cls: "bg-[#f2f9ee] text-[#2d5717] border-[#56ab29]/30",
                              };
                            case "regular":
                              return {
                                label: "Habitual",
                                cls: "bg-stone-100 text-stone-700 border-stone-200",
                              };
                            case "new":
                              return {
                                label: "Nueva",
                                cls: "bg-sky-50 text-sky-700 border-sky-200",
                              };
                            default:
                              return null;
                          }
                        };
                        return (
                          <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-100 pt-2 text-[11px] text-stone-600">
                            <Show when={tierMeta()}>
                              {(meta) => (
                                <span
                                  class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta().cls}`}
                                >
                                  {meta().label}
                                </span>
                              )}
                            </Show>
                            <Show when={st().atRisk}>
                              <span
                                title="Clienta habitual que lleva más de 60 días sin venir"
                                class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                              >
                                Hace tiempo sin venir
                              </span>
                            </Show>
                            <span>
                              <strong class="font-medium text-stone-700">Visitas:</strong>{" "}
                              {st().visitsCountYear} año · {st().visitsCount} total
                            </span>
                            <Show when={st().avgDaysBetweenVisits !== null}>
                              <span>
                                <strong class="font-medium text-stone-700">Cadencia:</strong> cada{" "}
                                {String(st().avgDaysBetweenVisits).replace(".", ",")} días
                              </span>
                            </Show>
                            <Show when={st().firstVisited}>
                              <span>
                                <strong class="font-medium text-stone-700">Primera visita:</strong>{" "}
                                {formatCompactDate(st().firstVisited)}
                              </span>
                            </Show>
                            <Show when={st().favoriteCenterLabel}>
                              <span>
                                <strong class="font-medium text-stone-700">Centro habitual:</strong>{" "}
                                {st().favoriteCenterLabel}
                              </span>
                            </Show>
                            <Show when={st().favoriteWorkerName}>
                              <span>
                                <strong class="font-medium text-stone-700">Esteticista:</strong>{" "}
                                {st().favoriteWorkerName}
                                <Show
                                  when={
                                    st().lastWorkerName &&
                                    st().lastWorkerName !== st().favoriteWorkerName
                                  }
                                >
                                  {" "}
                                  (última: {st().lastWorkerName})
                                </Show>
                              </span>
                            </Show>
                            <Show when={st().favoriteTreatmentTitle}>
                              <span
                                class="max-w-xs truncate"
                                title={st().favoriteTreatmentTitle ?? undefined}
                              >
                                <strong class="font-medium text-stone-700">Favorito:</strong>{" "}
                                {st().favoriteTreatmentTitle}
                              </span>
                            </Show>
                          </div>
                        );
                      }}
                    </Show>
                  </section>

                  {/* Upcoming appointments banner */}
                  <Show when={futureBookings().length > 0}>
                    <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
                      <div class="space-y-1 text-xs text-stone-700">
                        <For each={futureBookings()}>
                          {(ev) => (
                            <div class="truncate">
                              <span class="font-medium text-[#36671b]">Próxima cita:</span>{" "}
                              {formatBookingFutureWhen(ev.start, ev.end)}{" "}
                              <Show when={ev.workerLabel}>({ev.workerLabel}) </Show>- {ev.summary}
                            </div>
                          )}
                        </For>
                      </div>
                    </div>
                  </Show>

                  {/* Pending purchases cart */}
                  <ClientCartPanel
                    items={cartItems()}
                    onRemoveAt={(idx) => setCartItems((prev) => prev.filter((_, i) => i !== idx))}
                    onClear={() => setCartItems([])}
                    onCreateCustomBonus={() => {
                      const items = cartItems();
                      const total =
                        Math.round(items.reduce((sum, i) => sum + i.price, 0) * 100) / 100;
                      setSaleModalConfig({
                        kind: "bonusCard",
                        title: "Bono personalizado",
                        price: total,
                        cart: items.map((i) => i.id),
                        treatments: items.map((i) => i.id),
                        customTitleEditable: true,
                      });
                    }}
                    onConfirmPurchase={() => {
                      const items = cartItems();
                      const total =
                        Math.round(items.reduce((sum, i) => sum + i.price, 0) * 100) / 100;
                      setSaleModalConfig({
                        kind: "cart",
                        items,
                        totalPrice: total,
                      });
                    }}
                  />

                  {/* 5 Tabs bar matching legacy ClientInfo */}
                  <div
                    role="tablist"
                    aria-label="Secciones del cliente"
                    class="flex flex-wrap items-center gap-1 border-b border-stone-300/80 px-1"
                  >
                    <For each={CLIENT_TABS}>
                      {(tab) => {
                        const isActive = () => activeTab() === tab.id;
                        return (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={isActive()}
                            onClick={() => setActiveTab(tab.id)}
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

                  {/* Tab panels */}
                  <div
                    class={
                      detail().inactive && activeTab() === "bonos-activos"
                        ? "pointer-events-none opacity-60"
                        : ""
                    }
                  >
                    <Switch>
                      <Match when={activeTab() === "bonos-activos"}>
                        <ClientBonusesTab
                          todayCash={todayCash()}
                          activeOrders={activeOrders()}
                          activeBonuses={activeBonuses()}
                          expandedPanel={expandedPanel()}
                          onTogglePanel={togglePanel}
                          onUseSession={handleUseSession}
                          onReactivateSession={handleReactivateSession}
                          onUseCredit={(bonus) => {
                            setActionError(null);
                            setCreditBonusTarget(bonus);
                          }}
                          onCompletePay={(bonus) => {
                            setActionError(null);
                            setPayBonusTarget(bonus);
                          }}
                          onDeleteWithCash={handleDeleteWithCash}
                          onUseOrderTreatment={handleUseOrderTreatment}
                          onConvertOrderTreatmentBonus={handleConvertOrderTreatmentBonus}
                          onConvertOrderBonusCard={handleConvertOrderBonusCard}
                          onGiftOrderBonusCard={(order, entry) => {
                            setActionError(null);
                            setGiftTarget({ order, entry });
                          }}
                          onMarkProductSent={handleMarkProductSent}
                        />
                      </Match>

                      <Match when={activeTab() === "bonos-acabados"}>
                        <Show
                          when={finishedBonuses().length > 0}
                          fallback={
                            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
                              No hay bonos acabados o caducados.
                            </div>
                          }
                        >
                          <div class="space-y-2">
                            <For each={finishedBonuses()}>
                              {(bonus) => (
                                <ClientBonusCard
                                  bonus={bonus}
                                  mutedStyle
                                  expanded={expandedPanel() === bonus.id}
                                  onToggle={() => togglePanel(bonus.id)}
                                  onUseSession={handleUseSession}
                                  onReactivateSession={handleReactivateSession}
                                  onUseCredit={(b) => {
                                    setActionError(null);
                                    setCreditBonusTarget(b);
                                  }}
                                  onCompletePay={(b) => {
                                    setActionError(null);
                                    setPayBonusTarget(b);
                                  }}
                                  onDeleteWithCash={handleDeleteWithCash}
                                />
                              )}
                            </For>
                          </div>
                        </Show>
                      </Match>

                      <Match when={activeTab() === "online"}>
                        <Show
                          when={(workspace()?.orders.length ?? 0) > 0}
                          fallback={
                            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
                              No hay compras online registradas.
                            </div>
                          }
                        >
                          <div class="space-y-2">
                            <For each={workspace()?.orders ?? []}>
                              {(order) => (
                                <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 shadow-xs">
                                  <div class="flex items-center justify-between gap-2 text-xs font-semibold text-stone-900">
                                    <span>
                                      {order.timestamp
                                        ? formatTsLong(order.timestamp)
                                        : order.created || "—"}
                                    </span>
                                    <span class="tabular-nums">
                                      {formatCurrencyEur(order.amountEur)}
                                    </span>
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
                                                ({formatTsLong(item.timestamp!)})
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
                                              <Show when={gift.usedAt}>
                                                {" "}
                                                ({formatTsShort(gift.usedAt!)})
                                              </Show>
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
                      </Match>

                      <Match when={activeTab() === "caja"}>
                        <Show
                          when={(workspace()?.cash.length ?? 0) > 0}
                          fallback={
                            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
                              No hay movimientos de caja para este cliente.
                            </div>
                          }
                        >
                          <div class="space-y-1.5">
                            <For each={workspace()?.cash ?? []}>
                              {(item) => (
                                <div class="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
                                  <span class="w-40 shrink-0 text-xs text-stone-500">
                                    {formatTsShort(item.date)}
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
                                      <Show when={workspace()?.isMultipleCenter && item.user}>
                                        {" "}
                                        [{item.user}]
                                      </Show>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </For>
                          </div>
                        </Show>
                      </Match>

                      <Match when={activeTab() === "historico-citas"}>
                        <Show
                          when={pastBookings().length > 0}
                          fallback={
                            <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-6 text-center text-xs text-stone-500 shadow-xs">
                              No hay citas pasadas registradas.
                            </div>
                          }
                        >
                          <div class="space-y-1.5">
                            <For each={pastBookings()}>
                              {(booking) => (
                                <div class="flex items-center gap-3 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-xs">
                                  <span class="w-40 shrink-0 text-xs text-stone-500">
                                    {formatTsShort(booking.start)}
                                  </span>
                                  <span class="min-w-0 flex-1 text-xs font-medium text-stone-900">
                                    {booking.summary}
                                  </span>
                                  <span class="shrink-0 text-right text-xs text-stone-600">
                                    {[booking.centerLabel, booking.workerFullName]
                                      .filter(Boolean)
                                      .join(" - ") || "—"}
                                  </span>
                                </div>
                              )}
                            </For>
                          </div>
                        </Show>
                      </Match>
                    </Switch>
                  </div>
                </div>

                <Show when={!detail().inactive}>
                  <ClientFinderSidebar
                    items={catalogItems()}
                    onItemAction={handleFinderItemAction}
                  />
                </Show>
              </div>
            )}
          </Show>
        </Show>
      </div>

      {/* Edit client modal */}
      <ClientFormModal
        open={editOpen()}
        mode="edit"
        client={client()}
        desktopClient={props.desktopClient}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setClient(updated);
          setEditOpen(false);
          props.onClientUpdated?.(updated);
        }}
      />

      {/* Quick cash entry modal for this client */}
      <Show when={client()}>
        {(detail) => (
          <CashEntryModal
            open={cashModalOpen()}
            mode="create"
            selectedDate={getMadridDateTimeParts().dateStr}
            client={{
              id: detail().id,
              name: detail().name,
              surname: detail().surname,
              tel: detail().tel,
              email: detail().email,
              user: detail().user,
            }}
            editableCenters={(workspace()?.editableCenters ?? []).map((c) => ({
              ...c,
              color: "#cdfaff",
            }))}
            desktopClient={props.desktopClient}
            onClose={() => setCashModalOpen(false)}
            onSaved={() => {
              setCashModalOpen(false);
              void refreshWorkspace();
            }}
          />
        )}
      </Show>

      {/* Confirm dialog */}
      <ConfirmActionDialog
        open={Boolean(confirmState())}
        title={confirmState()?.title ?? ""}
        message={confirmState()?.message ?? ""}
        confirmLabel={confirmState()?.confirmLabel}
        danger={confirmState()?.danger}
        busy={actionBusy()}
        error={actionError()}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          const state = confirmState();
          if (state) void runAction(state.action, () => setConfirmState(null));
        }}
      />

      {/* Code prompt dialog (session reactivation) */}
      <PromptCodeDialog
        open={Boolean(promptState())}
        title={promptState()?.title ?? ""}
        message={promptState()?.message ?? ""}
        busy={actionBusy()}
        error={actionError()}
        onClose={() => setPromptState(null)}
        onSubmit={(code) => {
          const state = promptState();
          if (state)
            void runAction(
              () => state.action(code),
              () => setPromptState(null),
            );
        }}
      />

      {/* Complete payment modal */}
      <CompletePayBonusModal
        open={Boolean(payBonusTarget())}
        defaultAmount={payBonusTarget()?.remainingAmountToPay ?? 0}
        editableCenters={workspace()?.editableCenters ?? []}
        busy={actionBusy()}
        error={actionError()}
        onClose={() => setPayBonusTarget(null)}
        onSubmit={(payload) => {
          const target = payBonusTarget();
          const completePay = props.desktopClient.clients.completeBonusPayment;
          if (!target) return;
          void runAction(
            () =>
              completePay.mutate({
                bonusId: target.id,
                ...payload,
              }),
            () => setPayBonusTarget(null),
          );
        }}
      />

      {/* Use credit bonus modal */}
      <UseCreditBonusModal
        open={Boolean(creditBonusTarget())}
        busy={actionBusy()}
        error={actionError()}
        onClose={() => setCreditBonusTarget(null)}
        onSubmit={(payload) => {
          const target = creditBonusTarget();
          const useCredit = props.desktopClient.clients.useBonusCredit;
          if (!target) return;
          void runAction(
            () =>
              useCredit.mutate({
                bonusId: target.id,
                ...payload,
              }),
            () => setCreditBonusTarget(null),
          );
        }}
      />

      {/* Sale / purchase modal from right Finder or Cart */}
      <ClientSaleModal
        open={Boolean(saleModalConfig())}
        config={saleModalConfig()}
        clientId={props.clientId}
        editableCenters={workspace()?.editableCenters ?? []}
        desktopClient={props.desktopClient}
        onClose={() => setSaleModalConfig(null)}
        onCompleted={(clearedCart) => {
          setSaleModalConfig(null);
          if (clearedCart) setCartItems([]);
          void refreshWorkspace();
        }}
      />

      {/* Gift online item to another client modal */}
      <GiftOrderToClientModal
        open={Boolean(giftTarget())}
        itemTitle={giftTarget()?.entry.title ?? ""}
        desktopClient={props.desktopClient}
        busy={actionBusy()}
        error={actionError()}
        onClose={() => setGiftTarget(null)}
        onConfirm={(targetClientId) => {
          const target = giftTarget();
          const giftMutation = props.desktopClient.clients.giftOrderItemToClient;
          if (!target) return;
          void runAction(
            async () => {
              const res = await giftMutation.mutate({
                orderId: target.order.id,
                cartIndex: target.entry.index,
                targetClientId,
              });
              setGiftTarget(null);
              navigate(`/clientes/${encodeURIComponent(res.recipientClientId)}`);
            },
            () => setGiftTarget(null),
          );
        }}
      />
    </div>
  );
}
