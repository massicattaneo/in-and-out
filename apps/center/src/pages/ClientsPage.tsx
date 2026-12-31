import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientDetail, DesktopTodayBookingsResponse } from "@in-and-out/domain";
import { useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";
import { CashEntryModal } from "./CashEntryModal";
import { ClientDetailPanel } from "./ClientDetailPanel";
import { ClientSearchRail } from "./ClientSearchRail";
import { LinkBookingClientModal } from "./LinkBookingClientModal";
import { TodayBookingsPanel, type TodayBookingsStatusFilter } from "./TodayBookingsPanel";
import {
  patchTodayBookingClient,
  useLinkBookingClientState,
  usePayTodayBookingState,
} from "./useClientsPageActions";

export interface ClientsPageProps {
  desktopClient: DesktopApiClient;
  isWorker?: boolean;
}

function useClientsUrlFilters() {
  const [searchParams, setSearchParams] = useSearchParams<{
    q?: string;
    estado?: string;
    centro?: string;
    filtro?: string;
  }>();

  const searchQuery = () => (typeof searchParams.q === "string" ? searchParams.q : "");
  const statusFilter = (): TodayBookingsStatusFilter =>
    searchParams.estado === "recent" ||
    searchParams.estado === "now" ||
    searchParams.estado === "upcoming"
      ? searchParams.estado
      : "all";
  const centerFilter = () =>
    typeof searchParams.centro === "string" && searchParams.centro ? searchParams.centro : "all";
  const bookingsQuery = () => (typeof searchParams.filtro === "string" ? searchParams.filtro : "");

  const buildQuerySuffix = () => {
    const qs = new URLSearchParams();
    if (searchQuery()) qs.set("q", searchQuery());
    if (statusFilter() !== "all") qs.set("estado", statusFilter());
    if (centerFilter() !== "all") qs.set("centro", centerFilter());
    if (bookingsQuery()) qs.set("filtro", bookingsQuery());
    const serialized = qs.toString();
    return serialized ? `?${serialized}` : "";
  };

  return {
    searchQuery,
    statusFilter,
    centerFilter,
    bookingsQuery,
    buildQuerySuffix,
    setSearchQuery: (value: string) =>
      setSearchParams({ q: value || undefined }, { replace: true }),
    setStatusFilter: (next: TodayBookingsStatusFilter) =>
      setSearchParams({ estado: next === "all" ? undefined : next }, { replace: true }),
    setCenterFilter: (next: string) =>
      setSearchParams({ centro: next === "all" ? undefined : next }, { replace: true }),
    setBookingsQuery: (next: string) =>
      setSearchParams({ filtro: next || undefined }, { replace: true }),
  };
}

function patchUpdatedClientInTodayBookings(
  prev: DesktopTodayBookingsResponse,
  updated: DesktopClientDetail,
): DesktopTodayBookingsResponse {
  return {
    ...prev,
    bookings: prev.bookings.map((booking) =>
      booking.clientId === updated.id
        ? {
            ...booking,
            clientName: updated.name,
            clientSurname: updated.surname,
            clientTel: updated.tel,
          }
        : booking,
    ),
  };
}

function markBookingPaidInTodayData(
  prev: DesktopTodayBookingsResponse,
  bookingId: string,
  paidVia: "cash" | "bonus" = "cash",
): DesktopTodayBookingsResponse {
  return {
    ...prev,
    bookings: prev.bookings.map((b) =>
      b.id === bookingId ? { ...b, isPaid: true, paidVia } : b,
    ),
  };
}

function ClientsPageModals(props: {
  desktopClient: DesktopApiClient;
  linkModal: ReturnType<typeof useLinkBookingClientState>;
  payModal: ReturnType<typeof usePayTodayBookingState>;
  onBookingPaid: (bookingId: string, paidVia?: "cash" | "bonus") => void;
}) {
  return (
    <>
      <LinkBookingClientModal
        booking={props.linkModal.booking()}
        desktopClient={props.desktopClient}
        busy={props.linkModal.busy()}
        error={props.linkModal.error()}
        onClose={props.linkModal.close}
        onConfirm={(booking, client) => void props.linkModal.confirm(booking, client)}
      />

      <Show when={props.payModal.modalState()}>
        {(state) => (
          <CashEntryModal
            open={true}
            mode="create"
            selectedDate={state().selectedDate}
            client={state().launch.client}
            initialAmount={state().launch.amount}
            initialDescription={state().launch.description}
            initialCart={state().launch.cart}
            initialCenterId={state().launch.centerId}
            bookingId={state().bookingId}
            editableCenters={state().editableCenters}
            desktopClient={props.desktopClient}
            onClose={props.payModal.close}
            onSaved={(_dateMs, paidVia) => {
              const paidId = state().bookingId;
              props.payModal.close();
              props.onBookingPaid(paidId, paidVia);
            }}
          />
        )}
      </Show>
    </>
  );
}

export function ClientsPage(props: ClientsPageProps) {
  const params = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const filters = useClientsUrlFilters();

  const [todayData, setTodayData] = createSignal<DesktopTodayBookingsResponse>({
    centers: [],
    bookings: [],
  });
  const [loadingBookings, setLoadingBookings] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [nowMs, setNowMs] = createSignal(Date.now());
  const [reloadTrigger, setReloadTrigger] = createSignal(0);
  const [lastUpdatedClient, setLastUpdatedClient] = createSignal<DesktopClientDetail | null>(null);

  const selectedClientId = () => params.id ?? null;

  const loadBookings = async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!silent) {
      setLoadingBookings(true);
      setError(null);
    }
    try {
      const todayBookings = await props.desktopClient.bookings.today.query();
      setTodayData(todayBookings);
      if (silent) setError(null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las citas de hoy");
      }
    } finally {
      if (!silent) setLoadingBookings(false);
    }
  };

  onMount(() => {
    void loadBookings();
    const timer = setInterval(() => {
      setNowMs(Date.now());
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void loadBookings({ silent: true });
      }
    }, 60_000);
    onCleanup(() => clearInterval(timer));
  });

  const openClientDetail = (id: string) =>
    navigate(`/clientes/${encodeURIComponent(id)}${filters.buildQuerySuffix()}`);

  const openBookingEditor = (workerId: string, bookingId: string) =>
    navigate(`/citas/${encodeURIComponent(workerId)}/${encodeURIComponent(bookingId)}`);

  const handleClientUpdated = (updated: DesktopClientDetail) => {
    setLastUpdatedClient(updated);
    if (updated.inactive) setReloadTrigger((n) => n + 1);
    setTodayData((prev) => patchUpdatedClientInTodayBookings(prev, updated));
  };

  const linkModal = useLinkBookingClientState({
    getClient: () => props.desktopClient,
    onPatched: (bookingId, client) => {
      setTodayData((prev) => patchTodayBookingClient(prev, bookingId, client));
      void loadBookings({ silent: true });
    },
  });

  const payModal = usePayTodayBookingState({
    getClient: () => props.desktopClient,
    onError: setError,
  });

  const centerTitles = createMemo(() =>
    todayData()
      .centers.map((c) => c.label.toUpperCase())
      .join(", "),
  );

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      <ClientSearchRail
        desktopClient={props.desktopClient}
        selectedClientId={selectedClientId()}
        updatedClient={lastUpdatedClient()}
        reloadTrigger={reloadTrigger()}
        autoFocusSearch
        searchQuery={filters.searchQuery()}
        onSearchChange={filters.setSearchQuery}
        onError={setError}
        onClientSelect={(client) => openClientDetail(client.id)}
      />

      <section aria-label="Citas de hoy" class="flex min-h-0 min-w-0 flex-1 flex-col p-3.5">
        <Show when={error()}>
          {(err) => (
            <div class="mb-2.5 flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => {
                  setReloadTrigger((n) => n + 1);
                  void loadBookings();
                }}
                class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={selectedClientId()}
          fallback={
            <TodayBookingsPanel
              centerTitles={centerTitles()}
              centers={todayData().centers}
              bookings={todayData().bookings}
              loading={loadingBookings()}
              nowMs={nowMs()}
              isWorker={props.isWorker}
              payingBookingId={payModal.loadingBookingId()}
              statusFilter={filters.statusFilter()}
              centerFilter={filters.centerFilter()}
              query={filters.bookingsQuery()}
              onStatusChange={filters.setStatusFilter}
              onCenterChange={filters.setCenterFilter}
              onQueryChange={filters.setBookingsQuery}
              onRefresh={() => void loadBookings()}
              onEditBooking={openBookingEditor}
              onOpenClient={openClientDetail}
              onLinkClient={linkModal.open}
              onPayBooking={(booking) => void payModal.openForBooking(booking)}
            />
          }
        >
          {(id) => (
            <ClientDetailPanel
              clientId={id()}
              desktopClient={props.desktopClient}
              isWorker={props.isWorker}
              onBack={() => navigate(`/clientes${filters.buildQuerySuffix()}`)}
              onClientUpdated={handleClientUpdated}
            />
          )}
        </Show>
      </section>

      <ClientsPageModals
        desktopClient={props.desktopClient}
        linkModal={linkModal}
        payModal={payModal}
        onBookingPaid={(bookingId, paidVia) => {
          setTodayData((prev) => markBookingPaidInTodayData(prev, bookingId, paidVia));
          void loadBookings({ silent: true });
        }}
      />
    </div>
  );
}
