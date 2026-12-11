import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  adminMadridHourToUtcMs,
  adminUtcMsToMadridDecimalHour,
  calculateDesktopTreatmentsTotal,
  getAdminTreatmentsAverageHours,
  resolveAdminEventProcessId,
  type DesktopBookingEvent,
  type DesktopBookingsDayResponse,
  type DesktopClientSummary,
} from "@in-and-out/domain";
import { useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";
import { BookingsGrid } from "./BookingsGrid";
import { ClientSearchRail, formatClientPhone } from "./ClientSearchRail";
import { MiniCalendar } from "./MiniCalendar";
import {
  formatLongSpanishDate,
  getMadridDateTimeParts,
  getTodayMadridDateStr,
  isValidDateStr,
} from "./cashDateUtils";
import { formatDurationSpanish, NEW_EVENT_ID } from "./appointmentUtils";

function foldAccents(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export interface AppointmentDetailPageProps {
  desktopClient: DesktopApiClient;
}

export function AppointmentDetailPage(props: AppointmentDetailPageProps) {
  const params = useParams<{ workerId: string; eventId: string }>();
  const [searchParams] = useSearchParams<{
    date?: string;
    start?: string;
    end?: string;
    duration?: string;
    processId?: string;
    summary?: string;
    q?: string;
  }>();
  const navigate = useNavigate();

  const isNew = () => params.eventId === NEW_EVENT_ID;

  const initialDateStr = (() => {
    const rawDate = Array.isArray(searchParams.date) ? searchParams.date[0] : searchParams.date;
    if (isValidDateStr(rawDate)) return rawDate;
    const rawStart = Number(
      Array.isArray(searchParams.start) ? searchParams.start[0] : searchParams.start,
    );
    if (Number.isFinite(rawStart) && rawStart > 0) {
      return getMadridDateTimeParts(rawStart).dateStr;
    }
    return getTodayMadridDateStr();
  })();

  const [bookDate, setBookDate] = createSignal(initialDateStr);
  const [dayData, setDayData] = createSignal<DesktopBookingsDayResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const [selection, setSelection] = createSignal<DesktopBookingEvent | null>(null);
  const [sendConfirmationEmail, setSendConfirmationEmail] = createSignal(false);
  const [treatmentSearch, setTreatmentSearch] = createSignal(
    (Array.isArray(searchParams.q) ? searchParams.q[0] : searchParams.q) ?? "",
  );

  const canEdit = createMemo(() => bookDate() >= getTodayMadridDateStr());

  const loadDayForDate = async (dateStr: string) => {
    try {
      const res = await props.desktopClient.bookings.day.query({ date: dateStr });
      setDayData(res);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudieron cargar los datos del día");
    }
  };

  onMount(() => {
    const init = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        if (isNew()) {
          const d = bookDate();
          const rawStart = Number(
            Array.isArray(searchParams.start) ? searchParams.start[0] : searchParams.start,
          );
          const rawEnd = Number(
            Array.isArray(searchParams.end) ? searchParams.end[0] : searchParams.end,
          );
          const rawDuration = Number(
            Array.isArray(searchParams.duration) ? searchParams.duration[0] : searchParams.duration,
          );
          const rawProcId = Number(
            Array.isArray(searchParams.processId)
              ? searchParams.processId[0]
              : searchParams.processId,
          );
          const rawSummary = Array.isArray(searchParams.summary)
            ? searchParams.summary[0]
            : searchParams.summary;

          const startMs =
            Number.isFinite(rawStart) && rawStart > 0
              ? rawStart
              : adminMadridHourToUtcMs(d, 10);
          const duration =
            Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0.5;
          const endMs =
            Number.isFinite(rawEnd) && rawEnd > startMs
              ? rawEnd
              : startMs + Math.round(duration * 60 * 60 * 1000);
          const processId = Number.isFinite(rawProcId) && rawProcId > 0 ? rawProcId : 98;

          const day = await props.desktopClient.bookings.day.query({ date: d });
          setDayData(day);
          setSelection({
            id: NEW_EVENT_ID,
            workerId: params.workerId,
            summary: rawSummary ?? "",
            start: startMs,
            end: endMs,
            duration,
            label: "",
            processId,
            resolvedProcessId: processId,
            clientId: "",
            clientName: "",
            clientSurname: "",
            clientTel: "",
            clientEmail: "",
            treatments: [],
            email: "",
            blockedWith: "",
            reminderSent: "none",
            created: Date.now(),
            source: "admin",
          });
        } else {
          const existing = await props.desktopClient.bookings.byId.query({ id: params.eventId });
          const existingDate = getMadridDateTimeParts(existing.start).dateStr;
          setBookDate(existingDate);
          const day = await props.desktopClient.bookings.day.query({ date: existingDate });
          setDayData(day);
          setSelection(existing);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "No se pudo cargar la cita");
      } finally {
        setLoading(false);
      }
    };
    void init();
  });

  const handleDateChange = (nextDate: string) => {
    setBookDate(nextDate);
    setSelection((prev) => {
      if (!prev) return prev;
      const startDec = adminUtcMsToMadridDecimalHour(prev.start);
      const nextStart = adminMadridHourToUtcMs(nextDate, startDec);
      const nextEnd = nextStart + Math.round(prev.duration * 60 * 60 * 1000);
      return { ...prev, start: nextStart, end: nextEnd };
    });
    void loadDayForDate(nextDate);
  };

  createEffect(() => {
    const sel = selection();
    const data = dayData();
    if (!sel || !data) return;
    const nextResolved = resolveAdminEventProcessId(
      sel.treatments,
      sel.processId,
      data.treatments,
      data.processes,
    );
    if (nextResolved !== sel.resolvedProcessId) {
      setSelection((prev) => (prev ? { ...prev, resolvedProcessId: nextResolved } : prev));
    }
  });

  const worker = createMemo(() => {
    const data = dayData();
    const wid = selection()?.workerId ?? params.workerId;
    return data?.workers.find((w) => w.id === wid) ?? null;
  });

  const handleClientSelect = (client: DesktopClientSummary) => {
    setSelection((prev) =>
      prev
        ? {
            ...prev,
            clientId: client.id,
            clientName: client.name,
            clientSurname: client.surname,
            clientTel: client.tel,
            clientEmail: client.email,
            email: client.email,
          }
        : prev,
    );
  };

  const handleAddTreatment = (treatmentId: string) => {
    setSelection((prev) =>
      prev ? { ...prev, treatments: [...prev.treatments, treatmentId] } : prev,
    );
  };

  const handleRemoveTreatmentAt = (index: number) => {
    setSelection((prev) => {
      if (!prev) return prev;
      const next = [...prev.treatments];
      next.splice(index, 1);
      return { ...prev, treatments: next };
    });
  };

  const estimatedHours = createMemo(() => {
    const sel = selection();
    const data = dayData();
    if (!sel || !data || sel.treatments.length === 0) return 0;
    return getAdminTreatmentsAverageHours(sel.treatments, data.treatments);
  });

  const totalEur = createMemo(() => {
    const sel = selection();
    const data = dayData();
    if (!sel || !data) return 0;
    return calculateDesktopTreatmentsTotal({
      treatmentIds: sel.treatments,
      treatments: data.treatments,
      promotions: data.promotions,
      bonusCards: data.bonusCards,
    }).real;
  });

  const filteredTreatments = createMemo(() => {
    const data = dayData();
    if (!data) return [];
    const words = foldAccents(treatmentSearch()).trim().split(/\s+/).filter((w) => w.length > 1);
    const list = data.treatments.filter((t) => {
      if (words.length === 0) return true;
      const hay = foldAccents(`${t.type} ${t.title}`);
      return words.some((w) => hay.includes(w));
    });
    return [...list].sort((a, b) => a.title.localeCompare(b.title, "es"));
  });

  const canSendEmail = createMemo(() => {
    const sel = selection();
    const email = sel?.clientEmail || sel?.email || "";
    return Boolean(email.includes("@") && canEdit());
  });

  const handleSaveBooking = async () => {
    const sel = selection();
    if (!sel || saving() || !canEdit()) return;
    setSaveError(null);
    setSaving(true);
    try {
      if (isNew()) {
        await props.desktopClient.bookings.create.mutate({
          workerId: sel.workerId,
          start: sel.start,
          end: sel.end,
          summary: sel.summary,
          label: sel.label,
          processId: sel.processId,
          clientId: sel.clientId,
          email: sel.email || sel.clientEmail,
          treatments: sel.treatments,
          blockedWith: sel.blockedWith,
          sendConfirmationEmail: canSendEmail() && sendConfirmationEmail(),
          skipCheckAvailability: false,
        });
      } else {
        await props.desktopClient.bookings.update.mutate({
          id: sel.id,
          workerId: sel.workerId,
          start: sel.start,
          end: sel.end,
          summary: sel.summary,
          label: sel.label,
          processId: sel.processId,
          clientId: sel.clientId,
          email: sel.email || sel.clientEmail,
          treatments: sel.treatments,
          blockedWith: sel.blockedWith,
          skipCheckAvailability: false,
        });
      }
      navigate(`/citas?date=${encodeURIComponent(bookDate())}`);
    } catch {
      setSaveError("Parece que ya hay una cita en esas horas");
    } finally {
      setSaving(false);
    }
  };

  const sel = () => selection()!;
  const data = () => dayData()!;
  const clientFullName = () =>
    [sel().clientName, sel().clientSurname].filter(Boolean).join(" ").trim();
  const startStr = () => getMadridDateTimeParts(sel().start).timeStr;
  const endStr = () => getMadridDateTimeParts(sel().end).timeStr;

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      {/* Left Rail: MiniCalendar + ClientSearchRail */}
      <ClientSearchRail
        desktopClient={props.desktopClient}
        selectedClientId={selection()?.clientId || null}
        onClientSelect={handleClientSelect}
        topSlot={<MiniCalendar selectedDate={bookDate()} onSelectDate={handleDateChange} />}
      />

      {/* Right Workspace: EditBooking Form + TreatmentsFinder + Single-Worker Preview */}
      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 lg:flex-row lg:overflow-hidden">
        <Show
          when={!loading() && selection() && dayData()}
          fallback={
            <div class="flex flex-1 items-center justify-center rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
              <Show when={loadError()} fallback={"Cargando editor de cita..."}>
                {(err) => <span class="text-rose-700">{err()}</span>}
              </Show>
            </div>
          }
        >
                {/* Column 1: EditBooking Form */}
                <section
                  aria-label="Formulario de cita"
                  class="flex min-h-0 w-full shrink-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-3.5 shadow-xs lg:w-[340px]"
                >
                  <div class="space-y-2.5 text-xs text-stone-800">
                    {/* CONTACT */}
                    <div>
                      <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                        CONTACTO:
                      </div>
                      <div class="mt-1 flex items-center gap-1.5">
                        <Show when={sel().clientId || clientFullName()}>
                          <button
                            type="button"
                            aria-label="Quitar contacto"
                            disabled={!canEdit()}
                            onClick={() =>
                              setSelection((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      clientId: "",
                                      clientName: "",
                                      clientSurname: "",
                                      clientTel: "",
                                      clientEmail: "",
                                      email: "",
                                    }
                                  : prev,
                              )
                            }
                            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-stone-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                          >
                            ✕
                          </button>
                        </Show>
                        <span class="text-base font-semibold text-stone-900 capitalize">
                          {clientFullName() ? clientFullName().toLowerCase() : "Sin contacto"}
                        </span>
                      </div>
                      <Show when={sel().clientEmail || sel().clientTel}>
                        <div class="mt-0.5 text-[12px] text-stone-600">
                          {(sel().clientEmail || sel().email).toLowerCase()}
                          {sel().clientTel ? ` (${formatClientPhone(sel().clientTel)})` : ""}
                        </div>
                      </Show>
                    </div>

                    <hr class="border-stone-200" />

                    {/* DATE */}
                    <div>
                      <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                        FECHA:
                      </div>
                      <div class="mt-0.5 text-sm font-medium capitalize text-stone-900">
                        {formatLongSpanishDate(bookDate())}
                      </div>
                    </div>

                    <hr class="border-stone-200" />

                    {/* Blocked With checkbox */}
                    <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-800 select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(sel().blockedWith)}
                        onChange={(e) =>
                          setSelection((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  blockedWith: e.currentTarget.checked
                                    ? (worker()?.id ?? prev.workerId)
                                    : "",
                                }
                              : prev,
                          )
                        }
                        class="h-3.5 w-3.5 cursor-pointer accent-[#56ab29]"
                      />
                      <span>
                        {sel().blockedWith
                          ? `Cita bloqueada con ${worker()?.label ?? sel().workerId}`
                          : "Cita libre"}
                      </span>
                    </label>

                    <hr class="border-stone-200" />

                    {/* SCHEDULE */}
                    <div>
                      <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                        HORARIO:
                      </div>
                      <div class="mt-1 flex items-center gap-2">
                        <span class="text-sm font-semibold text-stone-900 tabular-nums">
                          {startStr()} - {endStr()}
                        </span>
                        <button
                          type="button"
                          aria-label="Reducir duración 15 minutos"
                          onClick={() =>
                            setSelection((prev) => {
                              if (!prev) return prev;
                              const nextDur = Math.max(0.25, prev.duration - 0.25);
                              return {
                                ...prev,
                                duration: nextDur,
                                end: prev.start + Math.round(nextDur * 60 * 60 * 1000),
                              };
                            })
                          }
                          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-stone-300 bg-white text-sm font-bold text-stone-700 hover:bg-stone-100"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          aria-label="Aumentar duración 15 minutos"
                          onClick={() =>
                            setSelection((prev) => {
                              if (!prev) return prev;
                              const nextDur = prev.duration + 0.25;
                              return {
                                ...prev,
                                duration: nextDur,
                                end: prev.start + Math.round(nextDur * 60 * 60 * 1000),
                              };
                            })
                          }
                          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-stone-300 bg-white text-sm font-bold text-stone-700 hover:bg-stone-100"
                        >
                          +
                        </button>
                      </div>
                      <div class="mt-1.5">
                        <span
                          class={`inline-flex items-center rounded-full border border-stone-900 px-2.5 py-0.5 text-[11px] font-medium process-color-${sel().resolvedProcessId}`}
                        >
                          {worker()?.label ?? sel().workerId}
                        </span>
                      </div>
                    </div>

                    <hr class="border-stone-200" />

                    {/* TREATMENTS */}
                    <Show when={sel().treatments.length > 0}>
                      <div class="space-y-1.5">
                        <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                          TRATAMIENTOS:
                        </div>
                        <ul class="max-h-36 space-y-1 overflow-y-auto">
                          <For each={sel().treatments}>
                            {(tid, idx) => {
                              const tr = data().treatments.find((t) => t.id === tid);
                              return (
                                <li class="flex items-center gap-1.5 text-xs">
                                  <button
                                    type="button"
                                    aria-label={`Eliminar tratamiento ${tr?.title ?? tid}`}
                                    disabled={!canEdit()}
                                    onClick={() => handleRemoveTreatmentAt(idx())}
                                    class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-stone-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                                  >
                                    ✕
                                  </button>
                                  <span class="truncate">
                                    {tr ? `${tr.type}: ${tr.title}` : tid}
                                  </span>
                                </li>
                              );
                            }}
                          </For>
                        </ul>

                        <Show
                          when={
                            estimatedHours() > 0 &&
                            Math.abs(estimatedHours() - sel().duration) > 1e-4
                          }
                        >
                          <div class="flex items-center gap-2 text-xs text-stone-700">
                            <span>Duracion estimada: {formatDurationSpanish(estimatedHours())}</span>
                            <button
                              type="button"
                              disabled={!canEdit()}
                              onClick={() =>
                                setSelection((prev) => {
                                  if (!prev) return prev;
                                  const est = estimatedHours();
                                  return {
                                    ...prev,
                                    duration: est,
                                    end: prev.start + Math.round(est * 60 * 60 * 1000),
                                  };
                                })
                              }
                              class="cursor-pointer rounded bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-900 hover:bg-stone-300 disabled:opacity-50"
                            >
                              APLICA
                            </button>
                          </div>
                        </Show>

                        <div class="text-sm font-semibold text-stone-900 tabular-nums">
                          TOTAL: {totalEur().toFixed(2)} Euro
                        </div>
                      </div>
                      <hr class="border-stone-200" />
                    </Show>

                    {/* Client notes */}
                    <Show when={sel().clientId || clientFullName()}>
                      <div>
                        <label
                          for="citas-client-notes"
                          class="block text-[11px] font-medium text-stone-600"
                        >
                          Notas para el cliente ...
                        </label>
                        <textarea
                          id="citas-client-notes"
                          rows={2}
                          value={sel().label}
                          onInput={(e) =>
                            setSelection((prev) =>
                              prev ? { ...prev, label: e.currentTarget.value } : prev,
                            )
                          }
                          class="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
                        />
                      </div>
                    </Show>

                    {/* Internal notes */}
                    <div>
                      <label
                        for="citas-internal-notes"
                        class="block text-[11px] font-medium text-stone-600"
                      >
                        Notas internas ...
                      </label>
                      <textarea
                        id="citas-internal-notes"
                        rows={2}
                        value={sel().summary}
                        onFocus={(e) => e.currentTarget.select()}
                        onInput={(e) =>
                          setSelection((prev) =>
                            prev ? { ...prev, summary: e.currentTarget.value } : prev,
                          )
                        }
                        class="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>

                    {/* Send confirmation email checkbox (new booking only) */}
                    <Show when={isNew()}>
                      <label
                        title="Selecionando esta opcion se enviarà un correo al cliente AHORA con los datos de la cita. El recordatorio es automatico para todos y no depende de esta casilla"
                        class={`flex items-center gap-2 text-xs select-none ${
                          canSendEmail() ? "cursor-pointer text-stone-800" : "text-stone-400"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!canSendEmail()}
                          checked={sendConfirmationEmail()}
                          onChange={(e) => setSendConfirmationEmail(e.currentTarget.checked)}
                          class="h-3.5 w-3.5 accent-[#56ab29]"
                        />
                        <span>Enviar correo de confirmación</span>
                      </label>
                    </Show>

                    <Show when={saveError()}>
                      {(err) => (
                        <p
                          role="alert"
                          class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800"
                        >
                          {err()}
                        </p>
                      )}
                    </Show>

                    <div class="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!canEdit() || saving()}
                        onClick={() => void handleSaveBooking()}
                        class="cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold tracking-wide text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {saving() ? "Guardando..." : "GUARDAR CITA"}
                      </button>
                      <button
                        type="button"
                        disabled={saving()}
                        onClick={() => navigate(`/citas?date=${encodeURIComponent(bookDate())}`)}
                        class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 uppercase hover:bg-stone-50"
                      >
                        ANULAR
                      </button>
                    </div>
                  </div>
                </section>

                {/* Column 2: TreatmentsFinder */}
                <section
                  aria-label="Buscador de tratamientos"
                  class="flex min-h-0 w-full shrink-0 flex-col rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs lg:w-[300px]"
                >
                  <input
                    type="text"
                    aria-label="Tratamientos"
                    placeholder="Tratamientos ..."
                    value={treatmentSearch()}
                    onFocus={(e) => e.currentTarget.select()}
                    onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
                    class="mb-2 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm focus:border-[#56ab29] focus:outline-none"
                  />
                  <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                    <For each={filteredTreatments()}>
                      {(tr) => {
                        const priceEur = calculateDesktopTreatmentsTotal({
                          treatmentIds: [tr.id],
                          treatments: data().treatments,
                          promotions: data().promotions,
                          bonusCards: data().bonusCards,
                        }).real;

                        return (
                          <button
                            type="button"
                            onClick={() => handleAddTreatment(tr.id)}
                            class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-stone-100 px-2.5 py-2 text-left transition hover:bg-stone-200/80"
                          >
                            <span class="flex h-7 w-9 shrink-0 items-center justify-center rounded-md bg-[#56ab29] text-sm font-bold text-white">
                              +
                            </span>
                            <div class="min-w-0 flex-1">
                              <div class="truncate text-xs font-medium text-stone-900">
                                {tr.type ? `${tr.type}: ${tr.title}` : tr.title}
                              </div>
                              <div class="text-xs text-stone-500 tabular-nums">
                                {priceEur.toFixed(2)} Euro
                              </div>
                            </div>
                          </button>
                        );
                      }}
                    </For>
                  </div>
                </section>

                {/* Column 3: Single-Worker Live Schedule Preview */}
                <div class="flex min-h-[420px] min-w-0 flex-1 flex-col gap-1.5 lg:min-h-0">
                  <div class="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200/80 bg-white px-3 py-1.5 text-[11px] text-stone-600 shadow-xs">
                    <span class="inline-flex items-center gap-1.5">
                      <span
                        class="inline-block h-3 w-3 rounded border border-stone-300"
                        style={{
                          "background-color": (() => {
                            const w = worker();
                            const s = w
                              ? data().dayShifts.find((sh) => sh.workerIndex === w.index)
                              : undefined;
                            const c = s
                              ? data().centers.find((ct) => ct.index === s.centerIndex)
                              : undefined;
                            return c ? `${c.color}88` : "#cdfaff88";
                          })(),
                        }}
                      />
                      <span>Libre</span>
                    </span>
                    <span class="inline-flex items-center gap-1.5">
                      <span class="process-color-disabled inline-block h-3 w-3 rounded border border-stone-400" />
                      <span>Ocupado</span>
                    </span>
                    <span class="inline-flex items-center gap-1.5">
                      <span
                        class={`inline-block h-3 w-3 rounded border border-stone-900 process-color-${sel().resolvedProcessId}`}
                      />
                      <span>Cita actual</span>
                    </span>
                  </div>
                  <BookingsGrid
                    dayData={data()}
                    workers={worker() ? [worker()!] : []}
                    dateStr={bookDate()}
                    isWorker={false}
                    nowMs={Date.now()}
                    selectionEvent={sel()}
                    onSelectRange={(_, startHour, endHour) => {
                      const nextStart = adminMadridHourToUtcMs(bookDate(), startHour);
                      const draggedDuration = Math.max(0.25, endHour - startHour);
                      const nextDuration =
                        draggedDuration > 0.25 ? draggedDuration : sel().duration;
                      const nextEnd = nextStart + Math.round(nextDuration * 60 * 60 * 1000);
                      setSelection((prev) =>
                        prev
                          ? {
                              ...prev,
                              start: nextStart,
                              end: nextEnd,
                              duration: nextDuration,
                            }
                          : prev,
                      );
                    }}
                  />
                </div>
        </Show>
      </div>
    </div>
  );
}
