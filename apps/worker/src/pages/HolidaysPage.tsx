import type { WorkerApiClient } from "@in-and-out/api-client";
import type { WorkerHolidayClosureItem, WorkerHolidaysOutput } from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, For, Show } from "solid-js";
import { RequestHolidayModal } from "../components/RequestHolidayModal";
import { formatSpanishShortDate } from "../utils/format";
import { CancelHolidayModal } from "./holidays/CancelHolidayModal";
import { HolidayBalanceCard } from "./holidays/HolidayBalanceCard";
import { HolidayClosuresList } from "./holidays/HolidayClosuresList";

export interface HolidaysPageProps {
  workerClient: WorkerApiClient;
}

interface HolidaysHeaderCardProps {
  yearOptions: readonly number[];
  selectedYear: number;
  canRequestHoliday: boolean;
  onSelectYear: (year: number) => void;
  onOpenRequestModal: () => void;
}

function HolidaysHeaderCard(props: HolidaysHeaderCardProps) {
  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-bold tracking-tight text-stone-900">Vacaciones</h1>
          <p class="text-xs text-stone-500">Consulta tu saldo y gestiona tus solicitudes</p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Seleccionar año"
        class="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-100 p-1"
      >
        <For each={props.yearOptions}>
          {(year) => {
            const active = () => props.selectedYear === year;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={active()}
                onClick={() => props.onSelectYear(year)}
                class={`min-h-[40px] cursor-pointer rounded-xl text-xs font-bold transition ${
                  active()
                    ? "bg-[#111111] text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {year}
              </button>
            );
          }}
        </For>
      </div>

      <button
        type="button"
        disabled={!props.canRequestHoliday}
        onClick={() => props.onOpenRequestModal()}
        class="mt-3 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#56ab29] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#499322] active:scale-[0.99] disabled:opacity-50"
      >
        <span aria-hidden="true">+</span>
        Pedir vacaciones
      </button>
    </div>
  );
}

interface HolidaysStatusBannersProps {
  feedback: string | null;
  error: string | null;
  onDismissFeedback: () => void;
  onRetry: () => void;
}

function HolidaysStatusBanners(props: HolidaysStatusBannersProps) {
  return (
    <>
      <Show when={props.feedback}>
        {(msg) => (
          <div
            role="status"
            class="flex items-center justify-between gap-3 rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-4 py-3 text-xs font-medium text-[#36671b]"
          >
            <span>{msg()}</span>
            <button
              type="button"
              onClick={() => props.onDismissFeedback()}
              aria-label="Cerrar aviso"
              class="cursor-pointer rounded-lg p-1 text-[#36671b]/70 hover:bg-[#d3edc4]/40"
            >
              ✕
            </button>
          </div>
        )}
      </Show>

      <Show when={props.error}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div class="font-semibold">Error al cargar vacaciones</div>
            <p class="mt-0.5 text-xs">{msg()}</p>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="mt-2.5 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>
    </>
  );
}

export function HolidaysPage(props: HolidaysPageProps) {
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1] as const;

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedYear, setSelectedYear] = createSignal(currentYear);
  const [holidaysSummary, setHolidaysSummary] = createSignal<WorkerHolidaysOutput | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);

  const [showLedger, setShowLedger] = createSignal(false);
  const [requestModalOpen, setRequestModalOpen] = createSignal(false);
  const [cancelTarget, setCancelTarget] = createSignal<WorkerHolidayClosureItem | null>(null);
  const [cancelling, setCancelling] = createSignal(false);
  const [cancelError, setCancelError] = createSignal<string | null>(null);

  let loadSeq = 0;

  const loadHolidays = async (year: number) => {
    const seq = ++loadSeq;
    setLoading(true);
    setError(null);
    try {
      const res = await props.workerClient.holidays.get.query({ year });
      if (seq !== loadSeq) return;
      setHolidaysSummary(res);
    } catch (err) {
      if (seq !== loadSeq) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar tus vacaciones.");
    } finally {
      if (seq === loadSeq) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    void loadHolidays(selectedYear());
  });

  // Auto-open request modal when arriving from Inicio via `/vacaciones?solicitar=1`.
  createEffect(() => {
    if (searchParams.solicitar === "1" && holidaysSummary()) {
      setRequestModalOpen(true);
      setSearchParams({ solicitar: undefined }, { replace: true });
    }
  });

  const handleCreated = (closure: WorkerHolidayClosureItem) => {
    const createdYear = Number(closure.fromDate.slice(0, 4));
    const rangeLabel =
      closure.fromDate === closure.toDate
        ? formatSpanishShortDate(closure.fromDate)
        : `${formatSpanishShortDate(closure.fromDate)} – ${formatSpanishShortDate(closure.toDate)}`;
    setFeedback(`Solicitud enviada para el ${rangeLabel}. Te avisaremos cuando sea revisada.`);
    if (createdYear !== selectedYear() && yearOptions.includes(createdYear)) {
      setSelectedYear(createdYear);
    } else {
      void loadHolidays(selectedYear());
    }
  };

  const handleConfirmCancel = async () => {
    const target = cancelTarget();
    if (!target || cancelling()) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await props.workerClient.holidays.cancel.mutate({ id: target.id });
      setCancelTarget(null);
      setFeedback("Solicitud de vacaciones cancelada.");
      await loadHolidays(selectedYear());
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "No se pudo cancelar la solicitud.");
    } finally {
      setCancelling(false);
    }
  };

  const handleRequestCancel = (item: WorkerHolidayClosureItem) => {
    setCancelError(null);
    setCancelTarget(item);
  };

  return (
    <section aria-label="Vacaciones" class="space-y-4">
      <HolidaysHeaderCard
        yearOptions={yearOptions}
        selectedYear={selectedYear()}
        canRequestHoliday={!loading() && Boolean(holidaysSummary())}
        onSelectYear={setSelectedYear}
        onOpenRequestModal={() => setRequestModalOpen(true)}
      />

      <HolidaysStatusBanners
        feedback={feedback()}
        error={error()}
        onDismissFeedback={() => setFeedback(null)}
        onRetry={() => void loadHolidays(selectedYear())}
      />

      <Show
        when={!loading()}
        fallback={
          <div class="space-y-4">
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-44 animate-pulse rounded-3xl bg-white/80" />
          </div>
        }
      >
        <Show when={holidaysSummary()}>
          {(holidays) => (
            <>
              <HolidayBalanceCard
                year={holidays().year}
                balance={holidays().balance}
                ledgerEntries={holidays().ledgerEntries}
                showLedger={showLedger()}
                onToggleLedger={() => setShowLedger(!showLedger())}
              />

              <HolidayClosuresList
                year={holidays().year}
                closures={holidays().closures}
                onRequestCancel={handleRequestCancel}
              />

              <RequestHolidayModal
                open={requestModalOpen()}
                workerClient={props.workerClient}
                minDaysHolidayRequest={holidays().minDaysHolidayRequest}
                earliestAllowedDate={holidays().earliestAllowedDate}
                onClose={() => setRequestModalOpen(false)}
                onCreated={handleCreated}
              />
            </>
          )}
        </Show>
      </Show>

      <CancelHolidayModal
        target={cancelTarget()}
        cancelling={cancelling()}
        error={cancelError()}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </section>
  );
}
