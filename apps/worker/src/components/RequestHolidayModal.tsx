import type { WorkerApiClient } from "@in-and-out/api-client";
import type { WorkerHolidayClosureItem, WorkerHolidayPreviewOutput } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { formatDaysValue, formatSpanishShortDate } from "../utils/format";

export interface RequestHolidayModalProps {
  open: boolean;
  workerClient: WorkerApiClient;
  minDaysHolidayRequest: number;
  earliestAllowedDate: string;
  onClose: () => void;
  onCreated: (closure: WorkerHolidayClosureItem) => void;
}

function HolidayModalHeader(props: {
  minDaysHolidayRequest: number;
  earliestAllowedDate: string;
  submitting: boolean;
  onClose: () => void;
}) {
  return (
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 id="request-holiday-title" class="text-base font-bold text-stone-900">
          Pedir vacaciones
        </h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Antelación mínima: {props.minDaysHolidayRequest} días (desde el{" "}
          {formatSpanishShortDate(props.earliestAllowedDate)}).
        </p>
      </div>
      <button
        type="button"
        disabled={props.submitting}
        onClick={() => props.onClose()}
        aria-label="Cerrar"
        class="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-400 hover:bg-stone-100 hover:text-stone-700"
      >
        ✕
      </button>
    </div>
  );
}

function HolidayDateRangeFields(props: {
  fromDate: string;
  toDate: string;
  earliestAllowedDate: string;
  onFromDateInput: (value: string) => void;
  onToDateInput: (value: string) => void;
}) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label
          for="holiday-from-date"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Desde
        </label>
        <input
          id="holiday-from-date"
          type="date"
          required
          min={props.earliestAllowedDate}
          value={props.fromDate}
          onInput={(e) => props.onFromDateInput(e.currentTarget.value)}
          class="mt-1.5 min-h-[46px] w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-base text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none sm:text-sm"
        />
      </div>

      <div>
        <label
          for="holiday-to-date"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Hasta
        </label>
        <input
          id="holiday-to-date"
          type="date"
          required
          min={props.fromDate || props.earliestAllowedDate}
          value={props.toDate}
          onInput={(e) => props.onToDateInput(e.currentTarget.value)}
          class="mt-1.5 min-h-[46px] w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-base text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none sm:text-sm"
        />
      </div>
    </div>
  );
}

function HolidayPreviewSummary(props: {
  loading: boolean;
  preview: WorkerHolidayPreviewOutput | null;
}) {
  return (
    <div class="rounded-2xl border border-stone-200 bg-stone-50/80 p-3.5">
      <Show
        when={!props.loading}
        fallback={<p class="text-xs font-medium text-stone-500">Calculando días laborables...</p>}
      >
        <Show when={props.preview}>
          {(p) => (
            <div class="space-y-2">
              <div class="grid grid-cols-2 gap-2 text-center">
                <div class="rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/80">
                  <div class="text-lg leading-tight font-bold text-stone-900">
                    {formatDaysValue(p().workingDays)}
                  </div>
                  <div class="text-[11px] font-medium text-stone-500">
                    {p().workingDays === 1 ? "día a descontar" : "días a descontar"}
                  </div>
                </div>
                <div class="rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200/80">
                  <div
                    class={`text-lg leading-tight font-bold ${
                      p().remainingAfter < 0 ? "text-rose-600" : "text-[#36671b]"
                    }`}
                  >
                    {formatDaysValue(p().remainingAfter)}
                  </div>
                  <div class="text-[11px] font-medium text-stone-500">
                    Saldo restante ({p().year})
                  </div>
                </div>
              </div>

              <Show when={!p().canSubmit && p().reason}>
                <p
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {p().reason}
                </p>
              </Show>
            </div>
          )}
        </Show>
      </Show>
    </div>
  );
}

export function RequestHolidayModal(props: RequestHolidayModalProps) {
  const [fromDate, setFromDate] = createSignal("");
  const [toDate, setToDate] = createSignal("");
  const [preview, setPreview] = createSignal<WorkerHolidayPreviewOutput | null>(null);
  const [loadingPreview, setLoadingPreview] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);
  const [submitError, setSubmitError] = createSignal<string | null>(null);

  let previewSeq = 0;

  // Initialize default dates when the modal opens.
  createEffect(() => {
    if (props.open) {
      const initial = props.earliestAllowedDate;
      setFromDate(initial);
      setToDate(initial);
      setSubmitError(null);
    }
  });

  // Fetch live server preview whenever dates change while open.
  createEffect(() => {
    if (!props.open) return;
    const from = fromDate();
    const to = toDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      setPreview(null);
      return;
    }

    const seq = ++previewSeq;
    setLoadingPreview(true);
    setSubmitError(null);

    void props.workerClient.holidays.preview
      .query({ fromDate: from, toDate: to })
      .then((res) => {
        if (seq !== previewSeq) return;
        setPreview(res);
      })
      .catch((err) => {
        if (seq !== previewSeq) return;
        setPreview(null);
        setSubmitError(err instanceof Error ? err.message : "No se pudo calcular la solicitud.");
      })
      .finally(() => {
        if (seq !== previewSeq) return;
        setLoadingPreview(false);
      });
  });

  const handleFromDateInput = (value: string) => {
    setFromDate(value);
    if (value && (!toDate() || toDate() < value)) {
      setToDate(value);
    }
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const currentPreview = preview();
    if (!currentPreview?.canSubmit || submitting()) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await props.workerClient.holidays.request.mutate({
        fromDate: fromDate(),
        toDate: toDate(),
      });
      props.onCreated(res.closure);
      props.onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-holiday-title"
        class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget && !submitting()) {
            props.onClose();
          }
        }}
      >
        <div class="worker-sheet-panel pb-safe-modal max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
          <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

          <HolidayModalHeader
            minDaysHolidayRequest={props.minDaysHolidayRequest}
            earliestAllowedDate={props.earliestAllowedDate}
            submitting={submitting()}
            onClose={() => props.onClose()}
          />

          <form onSubmit={(e) => void handleSubmit(e)} class="mt-4 space-y-4">
            <HolidayDateRangeFields
              fromDate={fromDate()}
              toDate={toDate()}
              earliestAllowedDate={props.earliestAllowedDate}
              onFromDateInput={handleFromDateInput}
              onToDateInput={setToDate}
            />

            <HolidayPreviewSummary loading={loadingPreview()} preview={preview()} />

            <Show when={submitError()}>
              {(err) => (
                <p
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {err()}
                </p>
              )}
            </Show>

            <div class="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
              <button
                type="submit"
                disabled={submitting() || loadingPreview() || !preview()?.canSubmit}
                class="min-h-[46px] w-full cursor-pointer rounded-2xl bg-[#56ab29] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#499322] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1"
              >
                {submitting() ? "Enviando..." : "Enviar solicitud"}
              </button>
              <button
                type="button"
                disabled={submitting()}
                onClick={() => props.onClose()}
                class="min-h-[46px] w-full cursor-pointer rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-1"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}
