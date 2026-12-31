import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashDayResponse,
  DesktopCashEntry,
  DesktopCatalogFinderItem,
  DesktopClientSummary,
} from "@in-and-out/domain";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal } from "solid-js";
import { CashDepositModal } from "./CashDepositModal";
import { CashEntryModal } from "./CashEntryModal";
import { ClientSearchRail } from "./ClientSearchRail";
import { MiniCalendar } from "./MiniCalendar";
import { CashDeleteModal } from "./cash/CashDeleteModal";
import { CashMovementsSection, type CashFilterTab } from "./cash/CashMovementsSection";
import { CashSummaryPanel } from "./cash/CashSummaryPanel";
import { getMadridDateTimeParts, getTodayMadridDateStr, isValidDateStr } from "./cashDateUtils";

export interface CashPageProps {
  desktopClient: DesktopApiClient;
}

interface CashEntryModalState {
  open: boolean;
  mode: "create" | "edit";
  entry: DesktopCashEntry | null;
  client: DesktopClientSummary | null;
  initialAmount?: number;
  initialDescription?: string;
  initialCart?: readonly string[];
}

const CLOSED_ENTRY_MODAL: CashEntryModalState = {
  open: false,
  mode: "create",
  entry: null,
  client: null,
};

function parseCashFilterTab(raw: string | string[] | undefined): CashFilterTab {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === "efectivo" || val === "tarjeta" || val === "online") return val;
  if (val === "salidas" || val === "outflows") return "outflows";
  return "all";
}

function serializeCashFilterTab(tab: CashFilterTab): string | undefined {
  if (tab === "all") return undefined;
  return tab === "outflows" ? "salidas" : tab;
}

function useCashUrlState() {
  const [searchParams, setSearchParams] = useSearchParams<{
    date?: string;
    tipo?: string;
    filtro?: string;
  }>();

  const selectedDate = createMemo(() => {
    const raw = Array.isArray(searchParams.date) ? searchParams.date[0] : searchParams.date;
    return isValidDateStr(raw) ? raw : getTodayMadridDateStr();
  });
  const activeTab = createMemo(() => parseCashFilterTab(searchParams.tipo));
  const filterQuery = createMemo(() => {
    const raw = Array.isArray(searchParams.filtro) ? searchParams.filtro[0] : searchParams.filtro;
    return typeof raw === "string" ? raw : "";
  });

  const isSelectedToday = createMemo(() => selectedDate() === getTodayMadridDateStr());

  return {
    selectedDate,
    isSelectedToday,
    activeTab,
    filterQuery,
    selectDate: (nextDate: string) => setSearchParams({ date: nextDate }),
    setActiveTab: (next: CashFilterTab) =>
      setSearchParams({ tipo: serializeCashFilterTab(next) }, { replace: true }),
    setFilterQuery: (next: string) =>
      setSearchParams({ filtro: next ? next : undefined }, { replace: true }),
  };
}

export function CashPage(props: CashPageProps) {
  const urlState = useCashUrlState();
  const navigate = useNavigate();
  const { selectedDate, isSelectedToday, activeTab, filterQuery } = urlState;
  const selectDateInUrl = urlState.selectDate;
  const setActiveTab = urlState.setActiveTab;
  const setFilterQuery = urlState.setFilterQuery;

  const [cashDay, setCashDay] = createSignal<DesktopCashDayResponse | null>(null);
  const [loadingDay, setLoadingDay] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [entryModalState, setEntryModalState] =
    createSignal<CashEntryModalState>(CLOSED_ENTRY_MODAL);
  const [depositOpen, setDepositOpen] = createSignal(false);
  const [deleteTarget, setDeleteTarget] = createSignal<DesktopCashEntry | null>(null);

  let dayRequestSeq = 0;

  const loadDay = async (dateStr: string) => {
    const seq = ++dayRequestSeq;
    setLoadingDay(true);
    setError(null);
    try {
      const response = await props.desktopClient.cash.day.query({ date: dateStr });
      if (seq !== dayRequestSeq) return;
      setCashDay(response);
    } catch (err) {
      if (seq !== dayRequestSeq) return;
      setError(err instanceof Error ? err.message : "No se pudo cargar la caja del día");
    } finally {
      if (seq === dayRequestSeq) {
        setLoadingDay(false);
      }
    }
  };

  createEffect(() => {
    void loadDay(selectedDate());
  });

  const editableCenters = createMemo(() => cashDay()?.editableCenters ?? []);
  const isSingleEditableCenter = createMemo(() => editableCenters().length === 1);
  const centerColorMap = createMemo(() => {
    const map = new Map<string, string>();
    for (const summary of cashDay()?.summaries ?? []) {
      map.set(summary.centerId, summary.color);
    }
    return map;
  });

  const handleQuickSaleSelect = (item: DesktopCatalogFinderItem) => {
    const amount = item.price > 0 ? item.price : item.credit;
    setEntryModalState({
      open: true,
      mode: "create",
      entry: null,
      client: null,
      initialDescription: item.label,
      initialAmount: amount,
      initialCart: item.cart.length > 0 ? item.cart : [item.id],
    });
  };

  const handleSavedEntry = (entryDateMs: number) => {
    setEntryModalState(CLOSED_ENTRY_MODAL);
    setDepositOpen(false);
    const savedDateStr = getMadridDateTimeParts(entryDateMs).dateStr;
    if (savedDateStr !== selectedDate()) {
      selectDateInUrl(savedDateStr);
    } else {
      void loadDay(selectedDate());
    }
  };

  const handleDeletedEntry = async () => {
    setDeleteTarget(null);
    await loadDay(selectedDate());
  };

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      <ClientSearchRail
        desktopClient={props.desktopClient}
        onError={(msg) => setError(msg)}
        onClientSelect={(client) =>
          setEntryModalState({ open: true, mode: "create", entry: null, client })
        }
        topSlot={<MiniCalendar selectedDate={selectedDate()} onSelectDate={selectDateInUrl} />}
      />

      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5 lg:flex-row lg:overflow-hidden">
        <CashMovementsSection
          selectedDate={selectedDate()}
          isSelectedToday={isSelectedToday()}
          loading={loadingDay()}
          error={error()}
          entries={cashDay()?.entries ?? []}
          canCreateEntry={editableCenters().length > 0}
          isMultipleCenter={cashDay()?.isMultipleCenter ?? false}
          centerColorMap={centerColorMap()}
          activeTab={activeTab()}
          filterQuery={filterQuery()}
          onTabChange={setActiveTab}
          onFilterQueryChange={setFilterQuery}
          onRetry={() => void loadDay(selectedDate())}
          onCreateEntry={() =>
            setEntryModalState({ open: true, mode: "create", entry: null, client: null })
          }
          onCreateDeposit={() => setDepositOpen(true)}
          onSelectDate={selectDateInUrl}
          onOpenClient={(clientId) => navigate(`/clientes/${encodeURIComponent(clientId)}`)}
          onOpenBooking={(workerId, bookingId) =>
            navigate(`/citas/${encodeURIComponent(workerId)}/${encodeURIComponent(bookingId)}`)
          }
          onEditEntry={(entry) =>
            setEntryModalState({ open: true, mode: "edit", entry, client: null })
          }
          onRequestDeleteEntry={(entry) => setDeleteTarget(entry)}
        />

        <CashSummaryPanel
          isSingleEditableCenter={isSingleEditableCenter()}
          desktopClient={props.desktopClient}
          summaries={cashDay()?.summaries ?? []}
          totalEntradas={cashDay()?.totalEntradas ?? 0}
          onQuickSaleSelect={handleQuickSaleSelect}
        />
      </div>

      <CashEntryModal
        open={entryModalState().open}
        mode={entryModalState().mode}
        selectedDate={selectedDate()}
        entry={entryModalState().entry}
        client={entryModalState().client}
        initialAmount={entryModalState().initialAmount}
        initialDescription={entryModalState().initialDescription}
        initialCart={entryModalState().initialCart}
        editableCenters={editableCenters()}
        desktopClient={props.desktopClient}
        onClose={() => setEntryModalState(CLOSED_ENTRY_MODAL)}
        onSaved={handleSavedEntry}
      />

      <CashDepositModal
        open={depositOpen()}
        selectedDate={selectedDate()}
        editableCenters={editableCenters()}
        desktopClient={props.desktopClient}
        onClose={() => setDepositOpen(false)}
        onSaved={handleSavedEntry}
      />

      <CashDeleteModal
        entry={deleteTarget()}
        desktopClient={props.desktopClient}
        onClose={() => setDeleteTarget(null)}
        onDeleted={handleDeletedEntry}
      />
    </div>
  );
}
