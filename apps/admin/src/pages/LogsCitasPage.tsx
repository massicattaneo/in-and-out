import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBookingLogsSearchOutput } from "@in-and-out/domain";
import { createSignal, onMount, Show } from "solid-js";
import {
  BookingLogsFilterBar,
  type BookingLogsActionFilter,
  type BookingLogsDateField,
} from "./logsCitas/BookingLogsFilterBar";
import { BookingLogsList } from "./logsCitas/BookingLogsList";

export interface LogsCitasPageProps {
  adminClient: AdminApiClient;
}

const PAGE_LIMIT = 50;

function formatLocalDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultDateRange(): { fromDate: string; toDate: string } {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return { fromDate: formatLocalDateYmd(weekAgo), toDate: formatLocalDateYmd(now) };
}

function BookingLogsPaginationBar(props: {
  result: AdminBookingLogsSearchOutput;
  loading: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  const rangeSummary = () => {
    const r = props.result;
    if (r.totalCount === 0) return "0 resultados";
    const start = r.offset + 1;
    const end = r.offset + r.items.length;
    return `Mostrando ${start.toLocaleString("es-ES")}–${end.toLocaleString("es-ES")} de ${r.totalCount.toLocaleString("es-ES")} registros`;
  };

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
      <span class="font-medium tabular-nums">{rangeSummary()}</span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          disabled={props.loading || props.result.offset === 0}
          onClick={() => props.onPrev()}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <button
          type="button"
          disabled={props.loading || !props.result.hasMore}
          onClick={() => props.onNext()}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}

export function LogsCitasPage(props: LogsCitasPageProps) {
  const defaults = getDefaultDateRange();
  const [bookingId, setBookingId] = createSignal("");
  const [clientId, setClientId] = createSignal("");
  const [fromDate, setFromDate] = createSignal(defaults.fromDate);
  const [toDate, setToDate] = createSignal(defaults.toDate);
  const [dateField, setDateField] = createSignal<BookingLogsDateField>("timestamp");
  const [action, setAction] = createSignal<BookingLogsActionFilter>("all");
  const [offset, setOffset] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [result, setResult] = createSignal<AdminBookingLogsSearchOutput | null>(null);

  const runSearch = async (nextOffset: number) => {
    setLoading(true);
    setError(null);
    setOffset(nextOffset);
    try {
      const data = await props.adminClient.settings.searchBookingLogs.query({
        bookingId: bookingId().trim() || undefined,
        clientId: clientId().trim() || undefined,
        fromDate: fromDate().trim() || undefined,
        toDate: toDate().trim() || undefined,
        dateField: dateField(),
        action: action(),
        limit: PAGE_LIMIT,
        offset: nextOffset,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los logs de citas.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void runSearch(0);
  });

  const handleSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    void runSearch(0);
  };

  const handleReset = () => {
    const fresh = getDefaultDateRange();
    setBookingId("");
    setClientId("");
    setFromDate(fresh.fromDate);
    setToDate(fresh.toDate);
    setDateField("timestamp");
    setAction("all");
    void runSearch(0);
  };

  const handleQuickBookingId = (id: string) => {
    setBookingId(id);
    setClientId("");
    setFromDate("");
    setToDate("");
    setAction("all");
    void runSearch(0);
  };

  const handleQuickClientId = (id: string) => {
    setClientId(id);
    setBookingId("");
    setFromDate("");
    setToDate("");
    setAction("all");
    void runSearch(0);
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-5xl space-y-4">
          <div>
            <h1 class="text-xl font-bold tracking-tight text-stone-900">Logs de Citas</h1>
            <p class="mt-0.5 text-xs text-stone-500">
              Busca en el historial de auditoría (
              <code class="font-mono text-stone-700">bookings-logs</code>) por Booking ID, Client ID
              o rango de fechas. Haz clic en cualquier ID de un resultado para seguir su trazabilidad
              completa.
            </p>
          </div>

          <BookingLogsFilterBar
            bookingId={bookingId()}
            clientId={clientId()}
            fromDate={fromDate()}
            toDate={toDate()}
            dateField={dateField()}
            action={action()}
            loading={loading()}
            onBookingIdChange={setBookingId}
            onClientIdChange={setClientId}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            onDateFieldChange={setDateField}
            onActionChange={setAction}
            onSubmit={handleSubmit}
            onReset={handleReset}
          />

          <Show when={error()}>
            {(msg) => (
              <div
                role="alert"
                class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {msg()}
              </div>
            )}
          </Show>

          <Show when={result()}>
            {(current) => (
              <div class="space-y-3">
                <BookingLogsPaginationBar
                  result={current()}
                  loading={loading()}
                  onPrev={() => void runSearch(Math.max(0, offset() - PAGE_LIMIT))}
                  onNext={() => void runSearch(offset() + PAGE_LIMIT)}
                />

                <Show
                  when={current().items.length > 0}
                  fallback={
                    <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                      No se encontraron registros en <code class="font-mono">bookings-logs</code>{" "}
                      para los filtros seleccionados.
                    </div>
                  }
                >
                  <BookingLogsList
                    items={current().items}
                    onFilterByBookingId={handleQuickBookingId}
                    onFilterByClientId={handleQuickClientId}
                  />
                </Show>
              </div>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
