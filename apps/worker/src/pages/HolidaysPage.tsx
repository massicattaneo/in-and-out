import type { WorkerApiClient } from "@in-and-out/api-client";
import type {
  WorkerHolidayCategory,
  WorkerHolidayClosureItem,
  WorkerHolidaysOutput,
} from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { RequestHolidayModal } from "../components/RequestHolidayModal";
import { formatDaysValue, formatSpanishShortDate } from "../utils/format";

export interface HolidaysPageProps {
  workerClient: WorkerApiClient;
}

const CATEGORY_LABELS: Record<WorkerHolidayCategory, string> = {
  annual: "Cuota anual",
  carryover: "Remanente",
  extra: "Días extra",
  adjustment: "Ajuste",
};

function getClosureBadge(item: WorkerHolidayClosureItem): { label: string; classes: string } {
  if (item.type === "exception") {
    return { label: "Baja médica", classes: "bg-sky-50 text-sky-800 border-sky-200" };
  }
  switch (item.status) {
    case "accepted":
      return { label: "Aceptada", classes: "bg-[#f2f9ee] text-[#36671b] border-[#d3edc4]" };
    case "rejected":
      return { label: "Rechazada", classes: "bg-rose-50 text-rose-700 border-rose-200" };
    default:
      return { label: "Pendiente", classes: "bg-amber-50 text-amber-800 border-amber-200" };
  }
}

export function HolidaysPage(props: HolidaysPageProps) {
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1] as const;

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedYear, setSelectedYear] = createSignal(currentYear);
  const [data, setData] = createSignal<WorkerHolidaysOutput | null>(null);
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
      setData(res);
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
    if (searchParams.solicitar === "1" && data()) {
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

  const nextExpiryLabel = createMemo(() => {
    const balance = data()?.balance;
    if (!balance || !balance.nextExpiryDate || balance.expiringSoonDays <= 0) return null;
    return {
      days: balance.expiringSoonDays,
      date: formatSpanishShortDate(balance.nextExpiryDate),
    };
  });

  return (
    <section aria-label="Vacaciones" class="space-y-4">
      {/* Header + Year Selector */}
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
          <For each={yearOptions}>
            {(year) => {
              const active = () => selectedYear() === year;
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active()}
                  onClick={() => setSelectedYear(year)}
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
          disabled={loading() || !data()}
          onClick={() => setRequestModalOpen(true)}
          class="mt-3 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#56ab29] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#499322] active:scale-[0.99] disabled:opacity-50"
        >
          <span aria-hidden="true">+</span>
          Pedir vacaciones
        </button>
      </div>

      <Show when={feedback()}>
        {(msg) => (
          <div
            role="status"
            class="flex items-center justify-between gap-3 rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-4 py-3 text-xs font-medium text-[#36671b]"
          >
            <span>{msg()}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Cerrar aviso"
              class="cursor-pointer rounded-lg p-1 text-[#36671b]/70 hover:bg-[#d3edc4]/40"
            >
              ✕
            </button>
          </div>
        )}
      </Show>

      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div class="font-semibold">Error al cargar vacaciones</div>
            <p class="mt-0.5 text-xs">{msg()}</p>
            <button
              type="button"
              onClick={() => void loadHolidays(selectedYear())}
              class="mt-2.5 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <Show
        when={!loading()}
        fallback={
          <div class="space-y-4">
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-44 animate-pulse rounded-3xl bg-white/80" />
          </div>
        }
      >
        <Show when={data()}>
          {(holidays) => (
            <>
              {/* FEFO KPI Strip (2x2 mobile grid) */}
              <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div class="grid grid-cols-2 gap-2.5">
                  <div class="rounded-2xl border border-[#d3edc4] bg-[#f5faf2] p-3">
                    <div class="text-[11px] font-semibold text-[#36671b]/80">Disponibles</div>
                    <div class="mt-1 text-2xl leading-none font-bold text-[#36671b]">
                      {formatDaysValue(holidays().balance.availableDays)}
                    </div>
                  </div>
                  <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
                    <div class="text-[11px] font-semibold text-stone-500">Pendientes</div>
                    <div
                      class={`mt-1 text-2xl leading-none font-bold ${
                        holidays().balance.pendingDays > 0 ? "text-amber-600" : "text-stone-800"
                      }`}
                    >
                      {formatDaysValue(holidays().balance.pendingDays)}
                    </div>
                  </div>
                  <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
                    <div class="text-[11px] font-semibold text-stone-500">Disfrutados</div>
                    <div class="mt-1 text-2xl leading-none font-bold text-stone-800">
                      {formatDaysValue(holidays().balance.usedDays)}
                    </div>
                  </div>
                  <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
                    <div class="text-[11px] font-semibold text-stone-500">Asignados</div>
                    <div class="mt-1 text-2xl leading-none font-bold text-stone-800">
                      {formatDaysValue(holidays().balance.allocatedDays)}
                    </div>
                  </div>
                </div>

                <Show when={nextExpiryLabel()}>
                  {(exp) => (
                    <div class="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                      <span aria-hidden="true">⏳</span>
                      <span>
                        <strong>{formatDaysValue(exp().days)} días</strong> caducan el{" "}
                        <strong>{exp().date}</strong>. Se consumirán automáticamente primero.
                      </span>
                    </div>
                  )}
                </Show>

                {/* Collapsible Saldo Movements */}
                <div class="mt-3 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    aria-expanded={showLedger()}
                    onClick={() => setShowLedger(!showLedger())}
                    class="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
                  >
                    <span>Movimientos de saldo ({holidays().ledgerEntries.length})</span>
                    <span aria-hidden="true" class="text-stone-400">
                      {showLedger() ? "▲" : "▼"}
                    </span>
                  </button>

                  <Show when={showLedger()}>
                    <div class="mt-2 space-y-2">
                      <Show
                        when={holidays().ledgerEntries.length > 0}
                        fallback={
                          <p class="py-3 text-center text-xs text-stone-500">
                            No hay movimientos registrados para {holidays().year}.
                          </p>
                        }
                      >
                        <For each={holidays().ledgerEntries}>
                          {(entry) => (
                            <div class="rounded-2xl border border-stone-100 bg-stone-50/70 px-3 py-2.5">
                              <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                  <div class="text-xs font-semibold text-stone-900">
                                    {entry.description}
                                  </div>
                                  <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                                    <span>{CATEGORY_LABELS[entry.category]}</span>
                                    <Show when={entry.expiresAt}>
                                      {(exp) => (
                                        <span class="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                          Caduca {formatSpanishShortDate(exp())}
                                        </span>
                                      )}
                                    </Show>
                                  </div>
                                </div>
                                <div class="shrink-0 text-right">
                                  <div
                                    class={`text-sm font-bold ${
                                      entry.days >= 0 ? "text-[#36671b]" : "text-rose-700"
                                    }`}
                                  >
                                    {entry.days >= 0 ? "+" : ""}
                                    {formatDaysValue(entry.days)} d
                                  </div>
                                  <Show when={entry.days > 0}>
                                    <div class="text-[10px] text-stone-500">
                                      Quedan {formatDaysValue(entry.remainingDays)} d
                                    </div>
                                  </Show>
                                </div>
                              </div>
                            </div>
                          )}
                        </For>
                      </Show>
                    </div>
                  </Show>
                </div>
              </div>

              {/* Holiday Requests & Absences List */}
              <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    Solicitudes y bajas ({holidays().year})
                  </h2>
                  <span class="text-xs font-medium text-stone-400">
                    {holidays().closures.length}
                  </span>
                </div>

                <Show
                  when={holidays().closures.length > 0}
                  fallback={
                    <div class="mt-3 rounded-2xl bg-stone-50 px-4 py-6 text-center text-xs text-stone-500">
                      No tienes solicitudes ni bajas registradas en {holidays().year}.
                    </div>
                  }
                >
                  <div class="mt-3 space-y-2.5">
                    <For each={holidays().closures}>
                      {(item) => {
                        const badge = getClosureBadge(item);
                        const rangeLabel =
                          item.fromDate === item.toDate
                            ? formatSpanishShortDate(item.fromDate)
                            : `${formatSpanishShortDate(item.fromDate)} – ${formatSpanishShortDate(item.toDate)}`;
                        return (
                          <article class="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
                            <div class="flex items-start justify-between gap-2">
                              <div class="min-w-0">
                                <div class="text-sm font-bold text-stone-900">{rangeLabel}</div>
                                <div class="mt-0.5 text-xs text-stone-600">
                                  {formatDaysValue(item.workingDays)}{" "}
                                  {item.workingDays === 1 ? "día" : "días"}
                                  <Show when={item.type === "exception" && item.description}>
                                    <span> · {item.description}</span>
                                  </Show>
                                </div>
                              </div>
                              <span
                                class={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                              >
                                {badge.label}
                              </span>
                            </div>

                            <Show when={item.canCancel}>
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelError(null);
                                  setCancelTarget(item);
                                }}
                                class="mt-3 min-h-[42px] w-full cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.99]"
                              >
                                Cancelar solicitud
                              </button>
                            </Show>
                          </article>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>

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

      {/* Bottom-Sheet Cancel Confirmation Modal */}
      <Show when={cancelTarget()}>
        {(target) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-holiday-title"
            class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !cancelling()) {
                setCancelTarget(null);
              }
            }}
          >
            <div class="worker-sheet-panel pb-safe-modal w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
              <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

              <h3 id="cancel-holiday-title" class="text-base font-bold text-stone-900">
                Cancelar solicitud
              </h3>
              <p class="mt-1.5 text-sm text-stone-600">
                ¿Seguro que quieres cancelar tu solicitud de vacaciones del{" "}
                <strong>
                  {target().fromDate === target().toDate
                    ? formatSpanishShortDate(target().fromDate)
                    : `${formatSpanishShortDate(target().fromDate)} al ${formatSpanishShortDate(target().toDate)}`}
                </strong>
                ?
              </p>

              <Show when={cancelError()}>
                {(err) => (
                  <p
                    role="alert"
                    class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    {err()}
                  </p>
                )}
              </Show>

              <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
                <button
                  type="button"
                  disabled={cancelling()}
                  onClick={() => void handleConfirmCancel()}
                  class="min-h-[46px] w-full cursor-pointer rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50 sm:flex-1"
                >
                  {cancelling() ? "Cancelando..." : "Sí, cancelar"}
                </button>
                <button
                  type="button"
                  disabled={cancelling()}
                  onClick={() => setCancelTarget(null)}
                  class="min-h-[46px] w-full cursor-pointer rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-1"
                >
                  Volver
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </section>
  );
}
