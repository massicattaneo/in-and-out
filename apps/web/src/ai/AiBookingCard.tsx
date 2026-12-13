import { useCustomerPlatform } from "@in-and-out/customer-ui/CustomerHomePage";
import { AuthModal } from "@in-and-out/customer-ui/desktop/AuthModal";
import { useAuth } from "@in-and-out/customer-ui/desktop/authStore";
import { useLocale, type Locale } from "@in-and-out/customer-ui/desktop/i18n";
import {
  formatEuroPrice,
  getAccountBasePath,
} from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import type { CreatedBookingResponse } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Portal } from "solid-js/web";
import {
  clearAiOAuthResume,
  consumePendingAiBooking,
  type PendingAiBooking,
} from "./aiOAuthResume";

export interface AiBookingProposalSlot {
  start: number;
  end: number;
  timeLabel: string;
  endTimeLabel: string;
}

export interface AiBookingProposalCenter {
  centerId: string;
  centerLabel: string;
  centerAddress: string;
  closed: boolean;
  slots: AiBookingProposalSlot[];
}

export interface AiBookingProposal {
  date: string;
  bookingOnlineEnabled: boolean;
  totalDurationMinutes: number;
  totalPrice: number;
  treatments: Array<{
    id: string;
    title: string;
    price: number;
    durationMinutes: number;
  }>;
  preferredCenterId?: string;
  timePreference?: "morning" | "afternoon" | "evening" | "any";
  centers: AiBookingProposalCenter[];
}

export interface AiBookingCardProps {
  proposal: AiBookingProposal;
  onNavigate: (href: string) => void;
  onPrepareOAuthResume?: (pending: PendingAiBooking) => void;
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMadridTodayStr(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function formatReadableDate(dateStr: string, locale: Locale): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

function matchesTimePreference(
  timeLabel: string,
  pref: AiBookingProposal["timePreference"],
): boolean {
  if (!pref || pref === "any") return false;
  const hour = Number(timeLabel.split(":")[0]);
  if (!Number.isFinite(hour)) return false;
  if (pref === "morning") return hour < 14;
  if (pref === "afternoon") return hour >= 14 && hour < 18;
  if (pref === "evening") return hour >= 18;
  return false;
}

/** Interactive live availability & in-chat booking confirmation card for AI Mode. */
export function AiBookingCard(props: AiBookingCardProps) {
  const { locale } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const [proposal, setProposal] = createSignal<AiBookingProposal>(props.proposal);
  const initialCenterId = (() => {
    const initial = props.proposal;
    if (
      initial.preferredCenterId &&
      initial.centers.some((c) => c.centerId === initial.preferredCenterId)
    ) {
      return initial.preferredCenterId;
    }
    return (
      initial.centers.find((c) => c.slots.length > 0)?.centerId ??
      initial.centers[0]?.centerId ??
      ""
    );
  })();
  const [selectedCenterId, setSelectedCenterId] = createSignal<string>(initialCenterId);
  const [selectedSlot, setSelectedSlot] = createSignal<AiBookingProposalSlot | null>(null);
  const [loadingDate, setLoadingDate] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const [confirmed, setConfirmed] = createSignal<CreatedBookingResponse | null>(null);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  const isEn = () => locale() === "en";
  const todayStr = getMadridTodayStr();

  const activeCenter = createMemo(() => {
    const p = proposal();
    return (
      p.centers.find((c) => c.centerId === selectedCenterId()) ??
      p.centers[0] ??
      null
    );
  });

  const treatmentsSummary = createMemo(() =>
    proposal()
      .treatments.map((t) => t.title)
      .join(" + "),
  );

  const loadAvailabilityForDate = async (targetDate: string) => {
    if (loadingDate() || targetDate < todayStr) return;
    const apiClient = platform().apiClient;
    if (!apiClient) return;

    setLoadingDate(true);
    setErrorMsg(null);
    setSelectedSlot(null);

    try {
      const current = proposal();
      const res = await apiClient.booking.availability.query({
        date: targetDate,
        treatmentIds: current.treatments.map((t) => t.id),
      });

      const metaById = new Map(current.centers.map((c) => [c.centerId, c]));
      const nextCenters: AiBookingProposalCenter[] = res.centers.map((c) => {
        const existing = metaById.get(c.centerId);
        return {
          centerId: c.centerId,
          centerLabel: existing?.centerLabel ?? c.centerId,
          centerAddress: existing?.centerAddress ?? "",
          closed: c.closed,
          slots: c.slots.map((s) => ({
            start: s.start,
            end: s.end,
            timeLabel: s.timeLabel,
            endTimeLabel: s.endTimeLabel,
          })),
        };
      });

      setProposal({
        ...current,
        date: res.date,
        bookingOnlineEnabled: res.bookingOnlineEnabled,
        totalDurationMinutes: res.totalDurationMinutes || current.totalDurationMinutes,
        centers: nextCenters,
      });

      if (!nextCenters.some((c) => c.centerId === selectedCenterId() && c.slots.length > 0)) {
        const fallback = nextCenters.find((c) => c.slots.length > 0) ?? nextCenters[0];
        if (fallback) setSelectedCenterId(fallback.centerId);
      }
    } catch {
      setErrorMsg(
        isEn()
          ? "Could not refresh availability for that date."
          : "No se pudo actualizar la disponibilidad para ese día.",
      );
    } finally {
      setLoadingDate(false);
    }
  };

  const executeBooking = async () => {
    const slot = selectedSlot();
    const center = activeCenter();
    const apiClient = platform().apiClient;
    if (!slot || !center || !apiClient || confirming()) return;

    setConfirming(true);
    setErrorMsg(null);

    try {
      const created = await apiClient.booking.create.mutate({
        date: proposal().date,
        start: slot.start,
        centerId: center.centerId,
        treatmentIds: proposal().treatments.map((t) => t.id),
      });
      setConfirmed(created);
      void auth.refreshNextBooking().catch(() => {});
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "";
      const isConflict = /no longer available|conflict/i.test(rawMsg);
      setErrorMsg(
        isConflict
          ? isEn()
            ? "That time slot was just taken. Refreshing available times…"
            : "Ese horario acaba de ocuparse. Actualizando horarios disponibles…"
          : rawMsg ||
              (isEn()
                ? "Could not complete the booking. Please try again."
                : "No se pudo completar la reserva. Inténtalo de nuevo."),
      );
      if (isConflict) {
        void loadAvailabilityForDate(proposal().date);
      }
    } finally {
      setConfirming(false);
    }
  };

  const handleConfirmClick = () => {
    const slot = selectedSlot();
    const center = activeCenter();
    if (!slot || !center) return;
    if (!auth.authenticated()) {
      props.onPrepareOAuthResume?.({
        date: proposal().date,
        centerId: center.centerId,
        slotStart: slot.start,
        treatmentIds: proposal().treatments.map((t) => t.id),
      });
      setAuthModalOpen(true);
      return;
    }
    void executeBooking();
  };

  // Resume pending booking automatically if the user just returned from Google/Facebook/Apple OAuth.
  createEffect(() => {
    if (!auth.authenticated() || confirmed() || confirming()) return;
    const current = proposal();
    const pending = consumePendingAiBooking(
      current.date,
      current.treatments.map((t) => t.id),
    );
    if (!pending) return;
    const center = current.centers.find((c) => c.centerId === pending.centerId);
    const slot = center?.slots.find((s) => s.start === pending.slotStart);
    if (!center || !slot) return;
    setSelectedCenterId(center.centerId);
    setSelectedSlot(slot);
    void executeBooking();
  });

  return (
    <div class="mt-3 w-full overflow-hidden rounded-2xl border border-[#d3ff00]/30 bg-[#151815] shadow-lg">
      <Show
        when={!confirmed()}
        fallback={
          <div class="p-4 sm:p-5">
            <div class="flex items-start gap-3">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#56ab29]/25 text-[#d3ff00]">
                <svg
                  class="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <div class="min-w-0 flex-1">
                <span class="text-[11px] font-bold tracking-wider text-[#d3ff00] uppercase">
                  {isEn() ? "Appointment confirmed" : "Cita confirmada"}
                </span>
                <h3 class="mt-0.5 text-base font-semibold text-white">
                  {confirmed()!.summary}
                </h3>
                <p class="mt-1 text-xs text-stone-300">
                  {formatReadableDate(proposal().date, locale())} · {confirmed()!.timeLabel} –{" "}
                  {confirmed()!.endTimeLabel} ({confirmed()!.durationMinutes} min)
                </p>
                <p class="mt-0.5 text-xs text-stone-400">
                  {confirmed()!.centerLabel}
                  {confirmed()!.centerAddress ? ` · ${confirmed()!.centerAddress}` : ""}
                </p>
                <Show when={confirmed()!.workerName}>
                  {(worker) => (
                    <p class="mt-0.5 text-xs text-stone-400">
                      {isEn() ? "Specialist" : "Especialista"}: {worker()}
                    </p>
                  )}
                </Show>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span class="text-xs text-stone-400">
                {isEn()
                  ? "We have sent a confirmation email."
                  : "Te hemos enviado un email de confirmación."}
              </span>
              <button
                type="button"
                onClick={() => props.onNavigate(getAccountBasePath(locale()))}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
              >
                {isEn() ? "View in My Account →" : "Ver en Mi Cuenta →"}
              </button>
            </div>
          </div>
        }
      >
        {/* Header: treatment + date stepper */}
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3">
          <div class="min-w-0">
            <span class="text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
              {isEn() ? "Live availability" : "Disponibilidad en tiempo real"}
            </span>
            <h3 class="truncate text-sm font-semibold text-white">{treatmentsSummary()}</h3>
            <p class="text-xs text-stone-400">
              {proposal().totalDurationMinutes} min ·{" "}
              <span class="font-semibold text-[#d3ff00]">
                {formatEuroPrice(proposal().totalPrice)}
              </span>
            </p>
          </div>

          <div class="flex items-center gap-1 rounded-xl border border-white/12 bg-black/30 p-1">
            <button
              type="button"
              disabled={loadingDate() || proposal().date <= todayStr}
              onClick={() => void loadAvailabilityForDate(shiftDateStr(proposal().date, -1))}
              aria-label={isEn() ? "Previous day" : "Día anterior"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-stone-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              ‹
            </button>
            <span class="min-w-[6.5rem] px-2 text-center text-xs font-semibold text-white capitalize">
              {formatReadableDate(proposal().date, locale())}
            </span>
            <button
              type="button"
              disabled={loadingDate()}
              onClick={() => void loadAvailabilityForDate(shiftDateStr(proposal().date, 1))}
              aria-label={isEn() ? "Next day" : "Día siguiente"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-stone-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              ›
            </button>
          </div>
        </div>

        {/* Center selector tabs */}
        <Show when={proposal().centers.length > 1}>
          <div class="flex gap-1.5 overflow-x-auto border-b border-white/8 px-4 py-2.5">
            <For each={proposal().centers}>
              {(center) => {
                const active = () => center.centerId === activeCenter()?.centerId;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCenterId(center.centerId);
                      setSelectedSlot(null);
                      setErrorMsg(null);
                    }}
                    class={`shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active()
                        ? "border-[#d3ff00] bg-[#d3ff00]/15 text-[#d3ff00]"
                        : "border-white/12 bg-white/5 text-stone-300 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    {center.centerLabel}{" "}
                    <span class="opacity-70">({center.slots.length})</span>
                  </button>
                );
              }}
            </For>
          </div>
        </Show>

        {/* Time slots grid */}
        <div class="p-4">
          <Show
            when={!loadingDate()}
            fallback={
              <p class="py-4 text-center text-xs text-stone-400">
                {isEn() ? "Checking live slots…" : "Consultando horarios disponibles…"}
              </p>
            }
          >
            <Show
              when={proposal().bookingOnlineEnabled}
              fallback={
                <p class="py-2 text-xs text-stone-300">
                  {isEn()
                    ? "Online booking is temporarily paused. Please call your preferred center."
                    : "La reserva online está pausada temporalmente. Llámanos al centro que prefieras."}
                </p>
              }
            >
              <Show
                when={activeCenter() && activeCenter()!.slots.length > 0}
                fallback={
                  <div class="flex flex-col items-center gap-2 py-3 text-center">
                    <p class="text-xs text-stone-400">
                      {activeCenter()?.closed
                        ? isEn()
                          ? "This center is closed on this date."
                          : "Este centro está cerrado en esta fecha."
                        : isEn()
                          ? "No available slots on this date."
                          : "No hay huecos disponibles este día."}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void loadAvailabilityForDate(shiftDateStr(proposal().date, 1))
                      }
                      class="cursor-pointer rounded-lg border border-[#d3ff00]/40 bg-[#d3ff00]/10 px-3 py-1.5 text-xs font-semibold text-[#d3ff00] transition-colors hover:bg-[#d3ff00]/20"
                    >
                      {isEn() ? "Check next day →" : "Ver día siguiente →"}
                    </button>
                  </div>
                }
              >
                <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  <For each={activeCenter()!.slots}>
                    {(slot) => {
                      const isSelected = () => selectedSlot()?.start === slot.start;
                      const isPreferred = () =>
                        matchesTimePreference(slot.timeLabel, proposal().timePreference);
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSlot(slot);
                            setErrorMsg(null);
                          }}
                          class={`cursor-pointer rounded-xl border px-2.5 py-2 text-center text-xs font-semibold transition-all ${
                            isSelected()
                              ? "border-[#d3ff00] bg-[#d3ff00] text-[#111111] shadow-[0_0_16px_rgba(211,255,0,0.3)]"
                              : isPreferred()
                                ? "border-[#56ab29]/70 bg-[#56ab29]/18 text-white hover:border-[#d3ff00]"
                                : "border-white/12 bg-white/5 text-stone-200 hover:border-white/30 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          {slot.timeLabel}
                        </button>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </Show>
          </Show>

          {/* Error banner */}
          <Show when={errorMsg()}>
            {(msg) => (
              <p class="mt-3 rounded-xl border border-red-400/35 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {msg()}
              </p>
            )}
          </Show>

          {/* Explicit Confirmation Summary */}
          <Show when={selectedSlot() && activeCenter()}>
            <div class="mt-4 flex flex-col gap-3 rounded-xl border border-[#56ab29]/50 bg-[#56ab29]/12 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 text-xs">
                <p class="font-semibold text-white">
                  {activeCenter()!.centerLabel} · {formatReadableDate(proposal().date, locale())}
                </p>
                <p class="mt-0.5 text-stone-300">
                  {selectedSlot()!.timeLabel} – {selectedSlot()!.endTimeLabel} ·{" "}
                  {treatmentsSummary()} ({formatEuroPrice(proposal().totalPrice)})
                </p>
              </div>
              <button
                type="button"
                disabled={confirming()}
                onClick={handleConfirmClick}
                class="shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#3f821c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {confirming()
                  ? isEn()
                    ? "Confirming…"
                    : "Confirmando…"
                  : auth.authenticated()
                    ? isEn()
                      ? "Confirm booking"
                      : "Confirmar reserva"
                    : isEn()
                      ? "Sign in & confirm"
                      : "Acceder y confirmar"}
              </button>
            </div>
          </Show>
        </div>
      </Show>

      {/* Inline AuthModal mounted via Portal so transform/overflow ancestors never clip it */}
      <Show when={authModalOpen()}>
        <Portal>
          <div class="relative z-[70]">
            <AuthModal
              open={authModalOpen()}
              onClose={() => {
                clearAiOAuthResume();
                setAuthModalOpen(false);
              }}
              onAuthenticated={() => {
                clearAiOAuthResume();
                setAuthModalOpen(false);
                void executeBooking();
              }}
              redirectTarget={
                typeof window !== "undefined"
                  ? `${window.location.pathname}${window.location.search}`
                  : "/es"
              }
              summary={
                selectedSlot() && activeCenter()
                  ? {
                      treatmentsLabel: treatmentsSummary(),
                      centerLabel: activeCenter()!.centerLabel,
                      dateTimeLabel: `${formatReadableDate(proposal().date, locale())} · ${selectedSlot()!.timeLabel}`,
                      priceLabel: formatEuroPrice(proposal().totalPrice),
                    }
                  : null
              }
            />
          </div>
        </Portal>
      </Show>
    </div>
  );
}
