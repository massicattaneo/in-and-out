import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminMongoHistoryAuditOutput,
  AdminMongoHistoryCleanupOutput,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

export interface MongoHistoryCleanupSectionProps {
  adminClient: AdminApiClient;
}

const LOG_MONTH_OPTIONS = [3, 6, 12, 24] as const;
const INVOICE_YEAR_OPTIONS = [2, 4, 6] as const;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatInt(value: number): string {
  return value.toLocaleString("es-ES");
}

function formatDateEs(msOrIso: number | string | null): string {
  if (msOrIso === null) return "—";
  return new Date(msOrIso).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function HistoryTargetCard(props: {
  title: string;
  subtitle: string;
  deletableCount: number;
  countDetail: string;
  footer: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <label class="flex cursor-pointer flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 transition hover:border-stone-300">
      <div>
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-semibold text-stone-900">{props.title}</div>
            <div class="mt-0.5 text-[11px] text-stone-500">{props.subtitle}</div>
          </div>
          <input
            type="checkbox"
            checked={props.checked}
            disabled={props.deletableCount === 0}
            onChange={(e) => props.onToggle(e.currentTarget.checked)}
            class="mt-0.5 h-4 w-4 rounded border-stone-300 accent-stone-900"
          />
        </div>
        <div class="mt-2.5 flex items-baseline gap-2">
          <span
            class={`text-lg font-bold tabular-nums ${props.deletableCount > 0 ? "text-rose-700" : "text-emerald-700"}`}
          >
            {formatInt(props.deletableCount)}
          </span>
          <span class="text-xs text-stone-500 tabular-nums">{props.countDetail}</span>
        </div>
      </div>
      <div class="mt-2 border-t border-stone-200/70 pt-2 text-[11px] text-stone-500 tabular-nums">
        {props.footer}
      </div>
    </label>
  );
}

function HistoryAuditCards(props: {
  audit: AdminMongoHistoryAuditOutput;
  cleanBookingLogs: boolean;
  cleanInvoicePdfs: boolean;
  onToggleBookingLogs: (checked: boolean) => void;
  onToggleInvoicePdfs: (checked: boolean) => void;
}) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <HistoryTargetCard
        title="Logs de agenda (bookings-logs)"
        subtitle={`Anteriores al ${formatDateEs(props.audit.bookingLogsCutoffIso)} (> ${props.audit.bookingLogsRetentionMonths} meses)`}
        deletableCount={props.audit.bookingLogs.deletableCount}
        countDetail={`de ${formatInt(props.audit.bookingLogs.totalCount)} registros (~${formatBytes(props.audit.bookingLogs.estimatedBytes)})`}
        footer={`Se conservan ${formatInt(props.audit.bookingLogs.keptCount)} · Más antiguo: ${formatDateEs(props.audit.bookingLogs.oldestTimestampMs)}`}
        checked={props.cleanBookingLogs}
        onToggle={props.onToggleBookingLogs}
      />
      <HistoryTargetCard
        title="PDFs de facturas de proveedores"
        subtitle={`Anteriores al ${formatDateEs(props.audit.invoicePdfCutoffIso)} (> ${props.audit.invoicePdfRetentionYears} años · solo PDF)`}
        deletableCount={props.audit.invoicePdfs.deletableCount}
        countDetail={`de ${formatInt(props.audit.invoicePdfs.totalWithPdfCount)} PDFs (${formatBytes(props.audit.invoicePdfs.deletablePdfBytes)} de ${formatBytes(props.audit.invoicePdfs.totalPdfBytes)})`}
        footer={`Se conservan los datos fiscales y BBVA · Más antigua: ${formatDateEs(props.audit.invoicePdfs.oldestInvoiceDateMs)}`}
        checked={props.cleanInvoicePdfs}
        onToggle={props.onToggleInvoicePdfs}
      />
    </div>
  );
}

function HistoryCleanupConfirmActions(props: {
  selectedLogsCount: number;
  selectedPdfsCount: number;
  selectedBytes: number;
  confirmOpen: boolean;
  cleaning: boolean;
  onRequestConfirm: () => void;
  onCancelConfirm: () => void;
  onConfirmCleanup: () => void;
}) {
  const hasSelection = () => props.selectedLogsCount > 0 || props.selectedPdfsCount > 0;

  return (
    <Show when={hasSelection()}>
      <Show
        when={props.confirmOpen}
        fallback={
          <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={props.cleaning}
              onClick={() => props.onRequestConfirm()}
              class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Limpiar histórico seleccionado (~{formatBytes(props.selectedBytes)})
            </button>
          </div>
        }
      >
        <div class="flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs font-medium text-rose-900">
            Se eliminarán permanentemente{" "}
            <Show when={props.selectedLogsCount > 0}>
              <strong>{formatInt(props.selectedLogsCount)} logs de agenda</strong>
            </Show>
            <Show when={props.selectedLogsCount > 0 && props.selectedPdfsCount > 0}> y </Show>
            <Show when={props.selectedPdfsCount > 0}>
              <strong>{formatInt(props.selectedPdfsCount)} PDFs de facturas</strong> (conservando
              los registros contables)
            </Show>
            .
          </p>
          <div class="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={props.cleaning}
              onClick={() => props.onCancelConfirm()}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={props.cleaning}
              onClick={() => props.onConfirmCleanup()}
              class="cursor-pointer rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {props.cleaning ? "Limpiando..." : "Confirmar limpieza"}
            </button>
          </div>
        </div>
      </Show>
    </Show>
  );
}

function HistoryRetentionSelectors(props: {
  logMonths: number;
  invoiceYears: number;
  onChangeLogMonths: (months: number) => void;
  onChangeInvoiceYears: (years: number) => void;
}) {
  return (
    <div class="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-stone-100 bg-stone-50/70 px-3.5 py-2.5 text-xs">
      <label class="flex items-center gap-2 text-stone-700">
        <span class="font-medium">Logs agenda:</span>
        <select
          value={props.logMonths}
          onChange={(e) => props.onChangeLogMonths(Number(e.currentTarget.value))}
          class="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-semibold text-stone-900"
        >
          <For each={LOG_MONTH_OPTIONS}>{(m) => <option value={m}>&gt; {m} meses</option>}</For>
        </select>
      </label>

      <label class="flex items-center gap-2 text-stone-700">
        <span class="font-medium">PDFs facturas:</span>
        <select
          value={props.invoiceYears}
          onChange={(e) => props.onChangeInvoiceYears(Number(e.currentTarget.value))}
          class="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-semibold text-stone-900"
        >
          <For each={INVOICE_YEAR_OPTIONS}>{(y) => <option value={y}>&gt; {y} años</option>}</For>
        </select>
      </label>
    </div>
  );
}

export function MongoHistoryCleanupSection(props: MongoHistoryCleanupSectionProps) {
  const [logMonths, setLogMonths] = createSignal<number>(6);
  const [invoiceYears, setInvoiceYears] = createSignal<number>(6);
  const [cleanLogs, setCleanLogs] = createSignal(true);
  const [cleanPdfs, setCleanPdfs] = createSignal(true);
  const [auditing, setAuditing] = createSignal(false);
  const [cleaning, setCleaning] = createSignal(false);
  const [confirmOpen, setConfirmOpen] = createSignal(false);
  const [audit, setAudit] = createSignal<AdminMongoHistoryAuditOutput | null>(null);
  const [result, setResult] = createSignal<AdminMongoHistoryCleanupOutput | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const runAudit = async (clearPreviousResult: boolean) => {
    setAuditing(true);
    setError(null);
    setConfirmOpen(false);
    if (clearPreviousResult) setResult(null);
    try {
      const next = await props.adminClient.settings.auditOldMongoHistory.mutate({
        bookingLogsRetentionMonths: logMonths(),
        invoicePdfRetentionYears: invoiceYears(),
      });
      setAudit(next);
      setCleanLogs(next.bookingLogs.deletableCount > 0);
      setCleanPdfs(next.invoicePdfs.deletableCount > 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo analizar el histórico de MongoDB.");
    } finally {
      setAuditing(false);
    }
  };

  const handleCleanup = async () => {
    const current = audit();
    if (!current || cleaning()) return;
    setCleaning(true);
    setError(null);
    try {
      const res = await props.adminClient.settings.cleanupOldMongoHistory.mutate({
        bookingLogsRetentionMonths: current.bookingLogsRetentionMonths,
        invoicePdfRetentionYears: current.invoicePdfRetentionYears,
        cleanBookingLogs: cleanLogs() && current.bookingLogs.deletableCount > 0,
        cleanInvoicePdfs: cleanPdfs() && current.invoicePdfs.deletableCount > 0,
      });
      setResult(res);
      setConfirmOpen(false);
      await runAudit(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo limpiar el histórico de MongoDB.");
    } finally {
      setCleaning(false);
    }
  };

  const selectedLogsCount = () => (audit() && cleanLogs() ? audit()!.bookingLogs.deletableCount : 0);
  const selectedPdfsCount = () => (audit() && cleanPdfs() ? audit()!.invoicePdfs.deletableCount : 0);
  const selectedBytes = () => {
    const a = audit();
    if (!a) return 0;
    return (cleanLogs() ? a.bookingLogs.estimatedBytes : 0) + (cleanPdfs() ? a.invoicePdfs.deletablePdfBytes : 0);
  };

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Limpieza de histórico antiguo</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Purga logs antiguos de agenda y elimina únicamente los PDFs binarios de facturas
            antiguas conservando los registros contables.
          </p>
        </div>

        <button
          type="button"
          disabled={auditing() || cleaning()}
          onClick={() => void runAudit(true)}
          class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {auditing() ? "Analizando..." : "Analizar histórico antiguo"}
        </button>
      </div>

      <HistoryRetentionSelectors
        logMonths={logMonths()}
        invoiceYears={invoiceYears()}
        onChangeLogMonths={(m) => {
          setLogMonths(m);
          setConfirmOpen(false);
        }}
        onChangeInvoiceYears={(y) => {
          setInvoiceYears(y);
          setConfirmOpen(false);
        }}
      />

      <Show when={error()}>
        {(msg) => (
          <div role="alert" class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {msg()}
          </div>
        )}
      </Show>

      <Show when={result()}>
        {(res) => (
          <div class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            <span class="font-semibold">Limpieza completada:</span> eliminados{" "}
            <strong>{formatInt(res().deletedBookingLogsCount)}</strong> logs de agenda y{" "}
            <strong>{formatInt(res().deletedInvoicePdfsCount)}</strong> PDFs de facturas (
            {formatBytes(res().freedInvoicePdfBytes)} de PDFs liberados).
            <Show when={res().errors.length > 0}>
              <div class="mt-1 text-rose-700">Errores: {res().errors.join(" · ")}</div>
            </Show>
          </div>
        )}
      </Show>

      <Show when={audit()}>
        {(current) => (
          <div class="mt-4 space-y-3 border-t border-stone-100 pt-4">
            <HistoryAuditCards
              audit={current()}
              cleanBookingLogs={cleanLogs()}
              cleanInvoicePdfs={cleanPdfs()}
              onToggleBookingLogs={setCleanLogs}
              onToggleInvoicePdfs={setCleanPdfs}
            />

            <Show
              when={current().bookingLogs.deletableCount > 0 || current().invoicePdfs.deletableCount > 0}
              fallback={
                <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  No hay logs ni PDFs de facturas anteriores al rango configurado.
                </div>
              }
            >
              <HistoryCleanupConfirmActions
                selectedLogsCount={selectedLogsCount()}
                selectedPdfsCount={selectedPdfsCount()}
                selectedBytes={selectedBytes()}
                confirmOpen={confirmOpen()}
                cleaning={cleaning()}
                onRequestConfirm={() => setConfirmOpen(true)}
                onCancelConfirm={() => setConfirmOpen(false)}
                onConfirmCleanup={() => void handleCleanup()}
              />
            </Show>
          </div>
        )}
      </Show>
    </section>
  );
}
