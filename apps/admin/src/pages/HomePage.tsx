import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDashboardOverviewResponse,
  AdminDashboardPeriodComparison,
  DesktopUser,
} from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createSignal, For, onMount, Show } from "solid-js";

export interface HomePageProps {
  user: DesktopUser | null;
  adminClient: AdminApiClient;
}

const eurFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const eurExactFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const longDateFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

function formatEur(value: number, exact = false): string {
  return exact ? eurExactFormatter.format(value) : eurFormatter.format(value);
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function formatDayMonth(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  if (!m || !d) return dateStr;
  return `${d}/${m}`;
}

function formatTodayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const formatted = longDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function DeltaPill(props: { delta: number | null; suffix?: string }) {
  const val = () => props.delta ?? 0;
  const positive = () => val() >= 0;
  return (
    <Show when={props.delta !== null}>
      <span
        class={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          positive()
            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80"
            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80"
        }`}
      >
        <span>{positive() ? "↑" : "↓"}</span>
        <span>
          {positive() ? "+" : ""}
          {val().toFixed(1).replace(".", ",")}%
        </span>
        <Show when={props.suffix}>
          <span class="font-normal opacity-80">{props.suffix}</span>
        </Show>
      </span>
    </Show>
  );
}

function ComparisonCard(props: {
  title: string;
  data: AdminDashboardPeriodComparison;
  previousLabel: string;
}) {
  const pctElapsed = () =>
    Math.min(100, Math.round((props.data.elapsedDays / Math.max(1, props.data.totalDays)) * 100));

  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">{props.title}</p>
            <p class="mt-0.5 text-[11px] text-stone-400">{props.data.label}</p>
          </div>
          <DeltaPill delta={props.data.deltaPct} />
        </div>

        <p class="mt-3 text-2xl font-semibold tracking-tight text-stone-900">
          {formatEur(props.data.currentEur)}
        </p>

        <p class="mt-1 text-xs text-stone-500">
          {props.previousLabel}:{" "}
          <span class="font-medium text-stone-700">{formatEur(props.data.previousEur)}</span>
        </p>
      </div>

      <div class="mt-4 space-y-2">
        <Show when={props.data.projectedEur !== null && props.data.elapsedDays < props.data.totalDays}>
          <div class="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-1.5 text-xs">
            <span class="text-stone-500">Proyección cierre</span>
            <span class="font-semibold text-stone-900">
              ~{formatEur(props.data.projectedEur ?? 0)}
            </span>
          </div>
        </Show>

        <div>
          <div class="flex items-center justify-between text-[11px] text-stone-400">
            <span>
              Día {props.data.elapsedDays} de {props.data.totalDays}
            </span>
            <span>{pctElapsed()}%</span>
          </div>
          <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              class="h-full rounded-full bg-stone-800 transition-all"
              style={{ width: `${pctElapsed()}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePage(props: HomePageProps) {
  const [data, setData] = createSignal<AdminDashboardOverviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [busyHolidayId, setBusyHolidayId] = createSignal<string | null>(null);
  const [actionNotice, setActionNotice] = createSignal<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await props.adminClient.dashboard.overview.query();
      setData(overview);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el resumen ejecutivo.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadOverview();
  });

  const handleHolidayDecision = async (
    id: string,
    workerName: string,
    status: "accepted" | "rejected",
  ) => {
    setBusyHolidayId(id);
    setActionNotice(null);
    try {
      await props.adminClient.closures.updateStatus.mutate({ id, status });
      setActionNotice(
        status === "accepted"
          ? `Vacaciones de ${workerName} aprobadas.`
          : `Vacaciones de ${workerName} rechazadas.`,
      );
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la solicitud de vacaciones.",
      );
    } finally {
      setBusyHolidayId(null);
    }
  };

  const hasAlerts = () => {
    const d = data();
    if (!d) return false;
    return (
      !d.alerts.bookingOnlineEnabled ||
      d.alerts.pendingProductOrdersCount > 0 ||
      d.alerts.highCashCentersCount > 0
    );
  };

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto bg-stone-50/60 p-6">
      <div class="mx-auto max-w-7xl space-y-6">
        {/* Top Greeting & Quick Access Bar */}
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Show when={props.user}>
              {(user) => (
                <h1 class="text-xl font-semibold tracking-tight text-stone-900">
                  Hola, {user().name}
                </h1>
              )}
            </Show>
            <p class="mt-0.5 text-sm text-stone-500">
              <Show when={data()} fallback="Resumen ejecutivo de In & Out Belleza.">
                {(d) => formatTodayHeading(d().todayDate)}
              </Show>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <A
              href="/empleados?tab=horas"
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
            >
              Libro Firmas
            </A>
            <A
              href="/trimestres"
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
            >
              Trimestres
            </A>
            <A
              href="/estadisticas"
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
            >
              Estadísticas
            </A>
            <A
              href="/calendario"
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
            >
              Calendario
            </A>
            <a
              href="/center/"
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
            >
              Ir a Centro ↗
            </a>
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading()}
              class="rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-stone-800 disabled:opacity-50"
            >
              {loading() ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        </div>

        {/* Error / Action Notices */}
        <Show when={error()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {err()}
            </div>
          )}
        </Show>

        <Show when={actionNotice()}>
          {(msg) => (
            <div
              role="status"
              class="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {msg()}
            </div>
          )}
        </Show>

        {/* Loading Skeleton */}
        <Show when={loading() && !data()}>
          <div class="grid gap-4 md:grid-cols-3">
            <For each={[1, 2, 3, 4, 5, 6]}>
              {() => (
                <div class="h-44 animate-pulse rounded-2xl border border-stone-200 bg-white p-5" />
              )}
            </For>
          </div>
        </Show>

        <Show when={data()}>
          {(overview) => (
            <div class="space-y-6">
              {/* 1. ACTION CENTER: Operational Alerts + Pending Holidays */}
              <Show when={hasAlerts() || overview().pendingHolidays.length > 0}>
                <div class="space-y-3" aria-label="Atención inmediata">
                  <Show when={hasAlerts()}>
                    <div class="flex flex-wrap items-center gap-2">
                      <Show when={!overview().alerts.bookingOnlineEnabled}>
                        <A
                          href="/ajustes"
                          class="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900 transition hover:bg-rose-100"
                        >
                          <span class="h-2 w-2 rounded-full bg-rose-500" />
                          Reservas online desactivadas
                          <span class="text-rose-600">→ Ajustes</span>
                        </A>
                      </Show>

                      <Show when={overview().alerts.pendingProductOrdersCount > 0}>
                        <a
                          href="/center/online"
                          class="inline-flex items-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
                        >
                          <span class="h-2 w-2 rounded-full bg-sky-500" />
                          {overview().alerts.pendingProductOrdersCount === 1
                            ? "1 pedido online pendiente de envío"
                            : `${overview().alerts.pendingProductOrdersCount} pedidos online pendientes de envío`}
                          <span class="text-sky-600">↗</span>
                        </a>
                      </Show>

                      <Show when={overview().alerts.highCashCentersCount > 0}>
                        <span class="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
                          <span class="h-2 w-2 rounded-full bg-amber-500" />
                          {overview().alerts.highCashCentersCount === 1
                            ? `1 centro supera ${formatEur(overview().alerts.highCashThresholdEur)} en efectivo`
                            : `${overview().alerts.highCashCentersCount} centros superan ${formatEur(overview().alerts.highCashThresholdEur)} en efectivo`}
                        </span>
                      </Show>
                    </div>
                  </Show>

                  <Show when={overview().pendingHolidays.length > 0}>
                    <div
                      role="status"
                      aria-label="Solicitudes de vacaciones pendientes"
                      class="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 shadow-xs"
                    >
                      <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div class="flex items-center gap-2.5">
                          <span class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-2 text-xs font-bold text-white">
                            {overview().pendingHolidays.length}
                          </span>
                          <div>
                            <h2 class="text-sm font-semibold text-amber-950">
                              {overview().pendingHolidays.length === 1
                                ? "1 solicitud de vacaciones pendiente de revisar"
                                : `${overview().pendingHolidays.length} solicitudes de vacaciones pendientes de revisar`}
                            </h2>
                            <p class="text-xs text-amber-900/80">
                              Puedes aprobar o rechazar directamente desde aquí.
                            </p>
                          </div>
                        </div>

                        <A
                          href="/empleados?tab=vacaciones"
                          class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-950"
                        >
                          Gestionar en Empleados
                          <span aria-hidden="true">→</span>
                        </A>
                      </div>

                      <div class="mt-3.5 space-y-2">
                        <For each={overview().pendingHolidays.slice(0, 5)}>
                          {(item) => {
                            const workerName = item.workerLabel || item.description;
                            const rangeLabel =
                              item.fromDate === item.toDate
                                ? formatShortDate(item.fromDate)
                                : `${formatShortDate(item.fromDate)} – ${formatShortDate(item.toDate)}`;
                            const isBusy = () => busyHolidayId() === item.id;

                            return (
                              <div class="flex flex-col justify-between gap-2 rounded-xl border border-amber-200/90 bg-white/95 px-3.5 py-2.5 sm:flex-row sm:items-center">
                                <div class="flex flex-wrap items-center gap-2 text-xs text-stone-800">
                                  <strong class="font-semibold text-stone-950">{workerName}</strong>
                                  <span class="text-stone-400">·</span>
                                  <span>{rangeLabel}</span>
                                  <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                    {item.daysCount} {item.daysCount === 1 ? "día" : "días"}
                                  </span>
                                  <Show when={item.description && item.description !== workerName}>
                                    <span class="text-stone-500">({item.description})</span>
                                  </Show>
                                </div>

                                <div class="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy()}
                                    onClick={() =>
                                      void handleHolidayDecision(item.id, workerName, "accepted")
                                    }
                                    class="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    Aprobar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy()}
                                    onClick={() =>
                                      void handleHolidayDecision(item.id, workerName, "rejected")
                                    }
                                    class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                                  >
                                    Rechazar
                                  </button>
                                </div>
                              </div>
                            );
                          }}
                        </For>
                        <Show when={overview().pendingHolidays.length > 5}>
                          <p class="text-xs font-medium text-amber-900">
                            +{overview().pendingHolidays.length - 5} solicitudes adicionales en
                            Empleados.
                          </p>
                        </Show>
                      </div>
                    </div>
                  </Show>
                </div>
              </Show>

              {/* 2. PULSO DE HOY */}
              <div class="space-y-2.5">
                <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                  Pulso de Hoy
                </h2>
                <div class="grid gap-4 lg:grid-cols-3">
                  {/* Card: Caja de Hoy */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <div class="flex items-start justify-between gap-2">
                        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                          Caja de Hoy
                        </p>
                        <DeltaPill delta={overview().today.revenueDeltaPct} suffix="vs sem. ant." />
                      </div>
                      <p class="mt-2.5 text-3xl font-semibold tracking-tight text-stone-900">
                        {formatEur(overview().today.revenueTotalEur, true)}
                      </p>

                      <div class="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                        <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
                          Tarjeta:{" "}
                          <strong class="font-semibold">
                            {formatEur(overview().today.revenueCardEur)}
                          </strong>
                        </span>
                        <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
                          Efectivo:{" "}
                          <strong class="font-semibold">
                            {formatEur(overview().today.revenueCashEur)}
                          </strong>
                        </span>
                        <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
                          Online:{" "}
                          <strong class="font-semibold">
                            {formatEur(overview().today.revenueOnlineEur)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div class="mt-4 space-y-1.5 border-t border-stone-100 pt-3">
                      <For each={overview().today.centers}>
                        {(center) => (
                          <div class="flex items-center justify-between text-xs">
                            <span class="flex items-center gap-2 text-stone-600">
                              <span
                                class="h-2.5 w-2.5 rounded-full"
                                style={{ "background-color": center.color || "#a8a29e" }}
                              />
                              {center.label}
                            </span>
                            <span class="font-semibold text-stone-900">
                              {formatEur(center.revenueEur, true)}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>

                  {/* Card: Agenda y Ocupación Hoy */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <div class="flex items-start justify-between gap-2">
                        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                          Agenda y Ocupación
                        </p>
                        <Show when={overview().today.occupancyPct !== null}>
                          <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                            {overview().today.occupancyPct}% ocupado
                          </span>
                        </Show>
                      </div>

                      <div class="mt-2.5 flex items-baseline gap-2">
                        <p class="text-3xl font-semibold tracking-tight text-stone-900">
                          {overview().today.appointmentsCount}
                        </p>
                        <span class="text-sm text-stone-500">
                          {overview().today.appointmentsCount === 1 ? "cita hoy" : "citas hoy"}
                        </span>
                      </div>
                      <p class="mt-1 text-xs text-stone-500">
                        {overview().today.bookedHours} h reservadas de{" "}
                        {overview().today.scheduledHours} h de turno
                      </p>
                    </div>

                    <div class="mt-4 space-y-2.5 border-t border-stone-100 pt-3">
                      <For each={overview().today.centers}>
                        {(center) => (
                          <div class="space-y-1">
                            <div class="flex items-center justify-between text-xs">
                              <span class="flex items-center gap-2 text-stone-600">
                                <span
                                  class="h-2.5 w-2.5 rounded-full"
                                  style={{ "background-color": center.color || "#a8a29e" }}
                                />
                                {center.label}
                              </span>
                              <span class="text-stone-700">
                                <strong class="font-semibold text-stone-900">
                                  {center.appointmentsCount}
                                </strong>{" "}
                                citas
                                <Show when={center.occupancyPct !== null}>
                                  <span class="text-stone-400"> · {center.occupancyPct}%</span>
                                </Show>
                              </span>
                            </div>
                            <div class="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                              <div
                                class="h-full rounded-full bg-emerald-600 transition-all"
                                style={{ width: `${center.occupancyPct ?? 0}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>

                  {/* Card: Equipo y Próximos 7 días */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <div class="flex items-center justify-between">
                        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                          Ausencias y Cierres (7 días)
                        </p>
                        <A
                          href="/cierres"
                          class="text-xs font-medium text-stone-500 hover:text-stone-900"
                        >
                          Ver cierres →
                        </A>
                      </div>

                      <Show
                        when={overview().upcomingAbsences.length > 0}
                        fallback={
                          <div class="mt-6 flex flex-col items-center justify-center rounded-xl bg-emerald-50/70 px-4 py-6 text-center">
                            <span class="text-xs font-semibold text-emerald-800">
                              Equipo completo esta semana
                            </span>
                            <span class="mt-1 text-[11px] text-emerald-700/80">
                              Sin ausencias ni cierres programados en los próximos 7 días.
                            </span>
                          </div>
                        }
                      >
                        <div class="mt-3 space-y-2">
                          <For each={overview().upcomingAbsences.slice(0, 5)}>
                            {(item) => {
                              const typeLabel =
                                item.type === "holiday"
                                  ? "Vacaciones"
                                  : item.type === "exception"
                                    ? "Baja / Permiso"
                                    : item.type === "bankHoliday"
                                      ? "Festivo"
                                      : "Cierre";
                              const range =
                                item.fromDate === item.toDate
                                  ? formatDayMonth(item.fromDate)
                                  : `${formatDayMonth(item.fromDate)}–${formatDayMonth(item.toDate)}`;
                              return (
                                <div class="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/80 px-3 py-2 text-xs">
                                  <div class="min-w-0">
                                    <div class="flex items-center gap-1.5">
                                      <span class="truncate font-semibold text-stone-900">
                                        {item.label}
                                      </span>
                                      <Show when={item.isToday}>
                                        <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                          Hoy
                                        </span>
                                      </Show>
                                    </div>
                                    <p class="truncate text-[11px] text-stone-500">
                                      {typeLabel}
                                      <Show when={item.description}> · {item.description}</Show>
                                    </p>
                                  </div>
                                  <span class="shrink-0 font-medium text-stone-700">{range}</span>
                                </div>
                              );
                            }}
                          </For>
                        </div>
                      </Show>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. TESORERÍA, FISCALIDAD Y PASIVOS */}
              <div class="space-y-2.5">
                <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                  Tesorería, Fiscalidad y Pasivos
                </h2>
                <div class="grid gap-4 lg:grid-cols-3">
                  {/* Card: Efectivo en Caja por Centro */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <div class="flex items-start justify-between gap-2">
                        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                          Efectivo en Caja
                        </p>
                        <A
                          href="/ajustes"
                          class="text-xs font-medium text-stone-500 hover:text-stone-900"
                        >
                          Ajustes →
                        </A>
                      </div>
                      <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
                        {formatEur(overview().cashDrawers.totalDrawerCashEur, true)}
                      </p>
                      <p class="mt-0.5 text-[11px] text-stone-400">
                        Total acumulado en cajones físicos
                      </p>
                    </div>

                    <div class="mt-4 space-y-2 border-t border-stone-100 pt-3">
                      <For each={overview().cashDrawers.centers}>
                        {(center) => (
                          <div class="flex items-center justify-between gap-2 text-xs">
                            <span class="flex items-center gap-2 text-stone-700">
                              <span
                                class="h-2.5 w-2.5 rounded-full"
                                style={{ "background-color": center.color || "#a8a29e" }}
                              />
                              <span>{center.label}</span>
                              <Show when={center.isHighCash}>
                                <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Depositar
                                </span>
                              </Show>
                            </span>
                            <span class="font-semibold text-stone-900">
                              {formatEur(center.drawerCashEur, true)}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>

                  {/* Card: IVA Estimado Q1-Q4 */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <div class="flex items-start justify-between gap-2">
                        <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                          IVA Estimado {overview().quarterlyVat.year}
                        </p>
                        <A
                          href="/trimestres"
                          class="text-xs font-medium text-stone-500 hover:text-stone-900"
                        >
                          Detalle →
                        </A>
                      </div>
                      <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
                        {formatEur(overview().quarterlyVat.totalVatPayableEur)}
                      </p>
                      <p class="mt-0.5 text-[11px] text-stone-400">
                        Acumulado anual (21% sobre base neta)
                      </p>
                    </div>

                    <div class="mt-4 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3">
                      <For each={overview().quarterlyVat.quarters}>
                        {(q) => (
                          <div
                            class={`rounded-xl border px-3 py-2 ${
                              q.isCurrent
                                ? "border-emerald-300 bg-emerald-50/70"
                                : q.isFuture
                                  ? "border-stone-100 bg-stone-50/50 opacity-55"
                                  : "border-stone-200/80 bg-stone-50/80"
                            }`}
                          >
                            <div class="flex items-center justify-between text-[11px]">
                              <span class="font-semibold text-stone-700">{q.label}</span>
                              <Show when={q.isCurrent}>
                                <span class="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                  Actual
                                </span>
                              </Show>
                            </div>
                            <p class="mt-1 text-sm font-semibold text-stone-900">
                              {q.isFuture ? "—" : formatEur(q.vatPayableEur)}
                            </p>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>

                  {/* Card: Pasivos Online (Regalos & Bonos) */}
                  <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
                    <div>
                      <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                        Pasivos Online Activos
                      </p>
                      <p class="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900">
                        {formatEur(overview().liabilities.totalActiveLiabilityEur)}
                      </p>
                      <p class="mt-0.5 text-[11px] text-stone-400">
                        Servicios ya cobrados pendientes de canjear
                      </p>
                    </div>

                    <div class="mt-4 space-y-2.5 border-t border-stone-100 pt-3">
                      <div class="rounded-xl bg-stone-50 px-3 py-2.5">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-semibold text-stone-800">
                            Regalos Online ({overview().liabilities.giftsValidCount})
                          </span>
                          <span class="font-semibold text-stone-900">
                            {formatEur(overview().liabilities.giftsValidEur)}
                          </span>
                        </div>
                        <p class="mt-0.5 text-[11px] text-stone-400">
                          Caducados ({overview().liabilities.giftsExpiredCount}):{" "}
                          {formatEur(overview().liabilities.giftsExpiredEur)}
                        </p>
                      </div>

                      <div class="rounded-xl bg-stone-50 px-3 py-2.5">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-semibold text-stone-800">
                            Bonos Activos ({overview().liabilities.bonusesValidCount})
                          </span>
                          <span class="font-semibold text-stone-900">
                            {formatEur(overview().liabilities.bonusesValidEur)}
                          </span>
                        </div>
                        <p class="mt-0.5 text-[11px] text-stone-400">
                          Caducados ({overview().liabilities.bonusesExpiredCount}):{" "}
                          {formatEur(overview().liabilities.bonusesExpiredEur)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. RITMO DEL NEGOCIO (YoY COMPARISONS) */}
              <div class="space-y-2.5">
                <div class="flex items-center justify-between">
                  <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    Ritmo del Negocio (Comparativa Interanual)
                  </h2>
                  <A
                    href="/estadisticas"
                    class="text-xs font-medium text-stone-500 hover:text-stone-900"
                  >
                    Ver analítica completa →
                  </A>
                </div>
                <div class="grid gap-4 md:grid-cols-3">
                  <ComparisonCard
                    title="Este Mes"
                    data={overview().comparisons.month}
                    previousLabel="Mismo periodo año ant."
                  />
                  <ComparisonCard
                    title="Este Trimestre"
                    data={overview().comparisons.quarter}
                    previousLabel="Mismo periodo año ant."
                  />
                  <ComparisonCard
                    title="Este Año (YTD)"
                    data={overview().comparisons.year}
                    previousLabel="Mismo periodo año ant."
                  />
                </div>
              </div>
            </div>
          )}
        </Show>
      </div>
    </section>
  );
}
