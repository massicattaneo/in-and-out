import type { WorkerApiClient } from "@in-and-out/api-client";
import type {
  DesktopUser,
  WorkerDayStatus,
  WorkerHomeOutput,
  WorkerWorktimeItem,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import {
  formatDaysValue,
  formatHoursValue,
  formatSpanishCompactDate,
  formatSpanishLongDate,
  formatSpanishShortDate,
  getInitials,
  resolveWorkerPhotoUrl,
} from "../utils/format";

export interface HomePageProps {
  user: DesktopUser | null;
  workerClient: WorkerApiClient;
  apiBaseUrl: string;
  onPendingCountChange?: (count: number) => void;
}

interface PendingConfirmAction {
  item: WorkerWorktimeItem;
  targetStatus: "worked" | "not-worked";
}

function getDayStatusBadge(status: WorkerDayStatus): { label: string; classes: string } {
  switch (status) {
    case "working":
      return { label: "Turno activo", classes: "bg-[#f2f9ee] text-[#36671b] border-[#d3edc4]" };
    case "day_off":
      return { label: "Día libre", classes: "bg-stone-100 text-stone-700 border-stone-200" };
    case "holiday":
      return { label: "Vacaciones", classes: "bg-sky-50 text-sky-800 border-sky-200" };
    case "exception":
      return { label: "Baja médica", classes: "bg-amber-50 text-amber-800 border-amber-200" };
    case "center_closure":
      return { label: "Centro cerrado", classes: "bg-rose-50 text-rose-800 border-rose-200" };
  }
}

export function HomePage(props: HomePageProps) {
  const [homeData, setHomeData] = createSignal<WorkerHomeOutput | null>(null);
  const [pendingWorktimes, setPendingWorktimes] = createSignal<WorkerWorktimeItem[]>([]);
  const [recentWorktimes, setRecentWorktimes] = createSignal<WorkerWorktimeItem[]>([]);
  const [recentLoaded, setRecentLoaded] = createSignal(false);
  const [showRecent, setShowRecent] = createSignal(false);
  const [loadingRecent, setLoadingRecent] = createSignal(false);

  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);

  const [confirmAction, setConfirmAction] = createSignal<PendingConfirmAction | null>(null);
  const [submittingConfirm, setSubmittingConfirm] = createSignal(false);
  const [confirmError, setConfirmError] = createSignal<string | null>(null);

  const loadHome = async () => {
    setLoading(true);
    setError(null);
    try {
      const [home, pending] = await Promise.all([
        props.workerClient.home.get.query(),
        props.workerClient.worktime.list.query({ status: "pending" }),
      ]);
      setHomeData(home);
      setPendingWorktimes(pending.items);
      props.onPendingCountChange?.(pending.items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar tus datos.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadHome();
  });

  const toggleRecentHistory = async () => {
    const nextOpen = !showRecent();
    setShowRecent(nextOpen);
    if (nextOpen && !recentLoaded()) {
      setLoadingRecent(true);
      try {
        const res = await props.workerClient.worktime.list.query({ status: "recent", limit: 20 });
        setRecentWorktimes(res.items);
        setRecentLoaded(true);
      } catch {
        // Keep collapsible usable if fetch fails
      } finally {
        setLoadingRecent(false);
      }
    }
  };

  const handleConfirmWorktime = async () => {
    const action = confirmAction();
    if (!action) return;
    setSubmittingConfirm(true);
    setConfirmError(null);
    try {
      const res = await props.workerClient.worktime.confirm.mutate({
        id: action.item.id,
        status: action.targetStatus,
      });
      const updatedPending = pendingWorktimes().filter((wt) => wt.id !== action.item.id);
      setPendingWorktimes(updatedPending);
      props.onPendingCountChange?.(updatedPending.length);

      if (recentLoaded()) {
        setRecentWorktimes([res.item, ...recentWorktimes()]);
      }
      setConfirmAction(null);
      setFeedback(
        action.targetStatus === "worked"
          ? `Turno del ${formatSpanishCompactDate(action.item.date)} confirmado como trabajado.`
          : `Turno del ${formatSpanishCompactDate(action.item.date)} marcado como no trabajado.`,
      );
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : "No se pudo confirmar el turno.");
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const displayName = createMemo(() => {
    const profile = homeData()?.profile;
    return profile?.fullName.trim() || profile?.label.trim() || props.user?.name || "Trabajadora";
  });

  const photoUrl = createMemo(() => {
    const photo = homeData()?.profile.photo ?? "";
    return resolveWorkerPhotoUrl(props.apiBaseUrl, photo);
  });

  const todayBadge = createMemo(() =>
    getDayStatusBadge(homeData()?.todayShift.dayStatus ?? "day_off"),
  );

  return (
    <section aria-label="Inicio" class="space-y-4">
      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div class="font-semibold">No pudimos cargar tu resumen</div>
            <p class="mt-0.5 text-xs">{msg()}</p>
            <button
              type="button"
              onClick={() => void loadHome()}
              class="mt-2.5 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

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

      <Show
        when={!loading()}
        fallback={
          <div class="space-y-4">
            <div class="h-24 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
          </div>
        }
      >
        <Show when={homeData()}>
          {(home) => (
            <>
              {/* 1. Profile Greeting Card */}
              <div class="flex items-center gap-3.5 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <Show
                  when={photoUrl()}
                  fallback={
                    <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#d3edc4] text-base font-bold text-[#36671b]">
                      {getInitials(displayName())}
                    </div>
                  }
                >
                  {(src) => (
                    <img
                      src={src()}
                      alt={displayName()}
                      class="h-14 w-14 shrink-0 rounded-2xl border border-stone-200 object-cover"
                    />
                  )}
                </Show>

                <div class="min-w-0 flex-1">
                  <p class="text-[11px] font-medium text-stone-500">
                    {formatSpanishLongDate(home().todayShift.date)}
                  </p>
                  <h1 class="truncate text-lg font-bold tracking-tight text-stone-900">
                    Hola, {displayName()}
                  </h1>
                  <Show when={home().profile.email}>
                    <p class="truncate text-xs text-stone-500">{home().profile.email}</p>
                  </Show>
                </div>
              </div>

              {/* 2. Today's Shift Snapshot */}
              <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    Tu turno hoy
                  </h2>
                  <span
                    class={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${todayBadge().classes}`}
                  >
                    {todayBadge().label}
                  </span>
                </div>

                <Show
                  when={home().todayShift.dayStatus === "working"}
                  fallback={
                    <div class="mt-3 rounded-2xl bg-stone-50 px-3.5 py-3 text-sm text-stone-600">
                      <Show
                        when={home().todayShift.closureDescription}
                        fallback={
                          <span>
                            {home().todayShift.dayStatus === "day_off"
                              ? "Hoy no tienes turno asignado."
                              : home().todayShift.dayStatus === "holiday"
                                ? "Disfruta de tus vacaciones."
                                : home().todayShift.dayStatus === "exception"
                                  ? "Día registrado como baja médica."
                                  : "El centro permanece cerrado hoy."}
                          </span>
                        }
                      >
                        {(desc) => <span>{desc()}</span>}
                      </Show>
                    </div>
                  }
                >
                  <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-stone-50/90 px-3.5 py-3">
                    <div class="space-y-1">
                      <Show when={home().todayShift.center}>
                        {(center) => (
                          <div class="flex items-center gap-2">
                            <span
                              class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                              style={{ "background-color": center().color || "#56ab29" }}
                            />
                            <span class="text-sm font-bold text-stone-900">{center().label}</span>
                          </div>
                        )}
                      </Show>
                      <div class="flex flex-wrap gap-1.5 text-xs font-medium text-stone-600">
                        <For each={home().todayShift.slots}>
                          {(slot) => (
                            <span class="rounded-lg bg-white px-2 py-0.5 shadow-2xs ring-1 ring-stone-200/80">
                              {slot.fromLabel} – {slot.toLabel}
                            </span>
                          )}
                        </For>
                      </div>
                    </div>

                    <div class="rounded-2xl bg-white px-3 py-2 text-center shadow-2xs ring-1 ring-stone-200/80">
                      <div class="text-lg leading-none font-bold text-stone-900">
                        {home().todayShift.appointmentsCount}
                      </div>
                      <div class="mt-0.5 text-[10px] font-medium text-stone-500">
                        {home().todayShift.appointmentsCount === 1 ? "cita hoy" : "citas hoy"}
                      </div>
                    </div>
                  </div>
                </Show>

                <A
                  href="/citas"
                  class="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-stone-800 active:scale-[0.99]"
                >
                  Ver agenda de hoy
                  <span aria-hidden="true">→</span>
                </A>
              </div>

              {/* 3. Holiday Balance Quick Card */}
              <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    Vacaciones {home().holidaySummary.year}
                  </h2>
                  <span class="text-[11px] font-medium text-stone-400">
                    Asignados: {formatDaysValue(home().holidaySummary.allocatedDays)} d
                  </span>
                </div>

                <div class="mt-3 grid grid-cols-3 gap-2">
                  <div class="rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-3 py-2.5 text-center">
                    <div class="text-xl leading-tight font-bold text-[#36671b]">
                      {formatDaysValue(home().holidaySummary.availableDays)}
                    </div>
                    <div class="mt-0.5 text-[11px] font-medium text-[#36671b]/80">Disponibles</div>
                  </div>
                  <div class="rounded-2xl border border-stone-200/80 bg-stone-50 px-3 py-2.5 text-center">
                    <div
                      class={`text-xl leading-tight font-bold ${
                        home().holidaySummary.pendingDays > 0 ? "text-amber-600" : "text-stone-800"
                      }`}
                    >
                      {formatDaysValue(home().holidaySummary.pendingDays)}
                    </div>
                    <div class="mt-0.5 text-[11px] font-medium text-stone-500">Pendientes</div>
                  </div>
                  <div class="rounded-2xl border border-stone-200/80 bg-stone-50 px-3 py-2.5 text-center">
                    <div class="text-xl leading-tight font-bold text-stone-800">
                      {formatDaysValue(home().holidaySummary.usedDays)}
                    </div>
                    <div class="mt-0.5 text-[11px] font-medium text-stone-500">Disfrutados</div>
                  </div>
                </div>

                <Show
                  when={
                    home().holidaySummary.expiringSoonDays > 0 &&
                    home().holidaySummary.nextExpiryDate
                  }
                >
                  <div class="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    <span aria-hidden="true">⏳</span>
                    <span>
                      Tienes{" "}
                      <strong>
                        {formatDaysValue(home().holidaySummary.expiringSoonDays)} días
                      </strong>{" "}
                      que caducan el{" "}
                      <strong>
                        {formatSpanishShortDate(home().holidaySummary.nextExpiryDate!)}
                      </strong>
                      .
                    </span>
                  </div>
                </Show>

                <div class="mt-3 grid grid-cols-2 gap-2">
                  <A
                    href="/vacaciones"
                    class="flex min-h-[44px] items-center justify-center rounded-2xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 active:scale-[0.99]"
                  >
                    Ver vacaciones
                  </A>
                  <A
                    href="/vacaciones?solicitar=1"
                    class="flex min-h-[44px] items-center justify-center rounded-2xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] active:scale-[0.99]"
                  >
                    Pedir vacaciones
                  </A>
                </div>
              </div>

              {/* 4. Worktime Confirmation Section */}
              <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    Confirmación horaria
                  </h2>
                  <Show when={pendingWorktimes().length > 0}>
                    <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {pendingWorktimes().length}{" "}
                      {pendingWorktimes().length === 1 ? "pendiente" : "pendientes"}
                    </span>
                  </Show>
                </div>

                <Show
                  when={pendingWorktimes().length > 0}
                  fallback={
                    <div class="mt-3 rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-4 py-3.5 text-center text-xs font-medium text-[#36671b]">
                      ¡Todo al día! No tienes turnos pendientes de confirmar.
                    </div>
                  }
                >
                  <div class="mt-3 space-y-2.5">
                    <For each={pendingWorktimes()}>
                      {(wt) => (
                        <article class="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
                          <div class="flex items-start justify-between gap-2">
                            <div>
                              <div class="text-sm font-bold text-stone-900">
                                {formatSpanishCompactDate(wt.date)}
                              </div>
                              <div class="mt-0.5 text-xs font-medium text-stone-600">
                                {wt.fromLabel} – {wt.toLabel} · {formatHoursValue(wt.durationHours)}
                              </div>
                            </div>
                            <span class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200/80">
                              <span
                                class="h-2 w-2 rounded-full"
                                style={{ "background-color": wt.centerColor || "#56ab29" }}
                              />
                              {wt.centerLabel}
                            </span>
                          </div>

                          <div class="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmError(null);
                                setConfirmAction({ item: wt, targetStatus: "worked" });
                              }}
                              class="min-h-[44px] cursor-pointer rounded-xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] active:scale-[0.98]"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmError(null);
                                setConfirmAction({ item: wt, targetStatus: "not-worked" });
                              }}
                              class="min-h-[44px] cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 active:scale-[0.98]"
                            >
                              No he trabajado
                            </button>
                          </div>
                        </article>
                      )}
                    </For>
                  </div>
                </Show>

                {/* Collapsible recent confirmed history */}
                <div class="mt-3 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void toggleRecentHistory()}
                    aria-expanded={showRecent()}
                    class="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
                  >
                    <span>Historial reciente</span>
                    <span aria-hidden="true" class="text-stone-400">
                      {showRecent() ? "▲" : "▼"}
                    </span>
                  </button>

                  <Show when={showRecent()}>
                    <div class="mt-2 space-y-2">
                      <Show
                        when={!loadingRecent()}
                        fallback={
                          <p class="py-3 text-center text-xs text-stone-500">
                            Cargando historial...
                          </p>
                        }
                      >
                        <Show
                          when={recentWorktimes().length > 0}
                          fallback={
                            <p class="py-3 text-center text-xs text-stone-500">
                              Aún no hay turnos confirmados recientemente.
                            </p>
                          }
                        >
                          <For each={recentWorktimes()}>
                            {(wt) => (
                              <div class="flex items-center justify-between gap-3 rounded-2xl border border-stone-100 bg-stone-50/60 px-3 py-2.5">
                                <div class="min-w-0">
                                  <div class="text-xs font-semibold text-stone-900">
                                    {formatSpanishCompactDate(wt.date)} · {wt.centerLabel}
                                  </div>
                                  <div class="text-[11px] text-stone-500">
                                    {wt.fromLabel} – {wt.toLabel} ·{" "}
                                    {formatHoursValue(wt.durationHours)}
                                  </div>
                                </div>
                                <span
                                  class={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    wt.status === "worked"
                                      ? "bg-[#f2f9ee] text-[#36671b]"
                                      : "bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {wt.status === "worked" ? "Trabajado" : "No trabajado"}
                                </span>
                              </div>
                            )}
                          </For>
                        </Show>
                      </Show>
                    </div>
                  </Show>
                </div>
              </div>
            </>
          )}
        </Show>
      </Show>

      {/* Mobile Bottom-Sheet Worktime Confirmation Modal */}
      <Show when={confirmAction()}>
        {(action) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-worktime-title"
            class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingConfirm()) {
                setConfirmAction(null);
              }
            }}
          >
            <div class="worker-sheet-panel pb-safe-modal w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
              <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200 sm:hidden" />

              <h3 id="confirm-worktime-title" class="text-base font-bold text-stone-900">
                {action().targetStatus === "worked"
                  ? "Confirmar turno trabajado"
                  : "Marcar turno como no trabajado"}
              </h3>
              <p class="mt-1.5 text-sm text-stone-600">
                {action().targetStatus === "worked"
                  ? "¿Confirmas que has trabajado el siguiente turno?"
                  : "¿Confirmas que NO has trabajado el siguiente turno?"}
              </p>

              <div class="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs">
                <div class="font-bold text-stone-900">
                  {formatSpanishLongDate(action().item.date)}
                </div>
                <div class="mt-1 text-stone-600">
                  {action().item.centerLabel} · {action().item.fromLabel} – {action().item.toLabel}{" "}
                  ({formatHoursValue(action().item.durationHours)})
                </div>
              </div>

              <Show when={confirmError()}>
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
                  disabled={submittingConfirm()}
                  onClick={() => void handleConfirmWorktime()}
                  class={`min-h-[46px] w-full cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 sm:flex-1 ${
                    action().targetStatus === "worked"
                      ? "bg-[#56ab29] hover:bg-[#499322]"
                      : "bg-stone-900 hover:bg-stone-800"
                  }`}
                >
                  {submittingConfirm() ? "Guardando..." : "Sí, confirmar"}
                </button>
                <button
                  type="button"
                  disabled={submittingConfirm()}
                  onClick={() => setConfirmAction(null)}
                  class="min-h-[46px] w-full cursor-pointer rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-1"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </section>
  );
}
