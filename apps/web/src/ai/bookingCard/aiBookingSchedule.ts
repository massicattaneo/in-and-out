import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";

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

export interface AvailabilityCenterSummary {
  centerId: string;
  closed: boolean;
  slots: ReadonlyArray<AiBookingProposalSlot>;
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getMadridTodayStr(): string {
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

export function formatReadableDate(dateStr: string, locale: Locale): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function matchesTimePreference(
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

export function resolveInitialCenterId(proposal: AiBookingProposal): string {
  if (
    proposal.preferredCenterId &&
    proposal.centers.some((c) => c.centerId === proposal.preferredCenterId)
  ) {
    return proposal.preferredCenterId;
  }
  return (
    proposal.centers.find((c) => c.slots.length > 0)?.centerId ??
    proposal.centers[0]?.centerId ??
    ""
  );
}

export function mergeAvailabilityCenters(
  currentCenters: readonly AiBookingProposalCenter[],
  incomingCenters: readonly AvailabilityCenterSummary[],
): AiBookingProposalCenter[] {
  const metaById = new Map(currentCenters.map((c) => [c.centerId, c]));
  return incomingCenters.map((c) => {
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
}

export function resolveBookingError(
  err: unknown,
  locale: Locale,
): { message: string; isConflict: boolean } {
  const isEn = locale === "en";
  const rawMsg = err instanceof Error ? err.message : "";
  const isConflict = /no longer available|conflict/i.test(rawMsg);
  if (isConflict) {
    return {
      isConflict: true,
      message: isEn
        ? "That time slot was just taken. Refreshing available times…"
        : "Ese horario acaba de ocuparse. Actualizando horarios disponibles…",
    };
  }
  const fallback = isEn
    ? "Could not complete the booking. Please try again."
    : "No se pudo completar la reserva. Inténtalo de nuevo.";
  return {
    isConflict: false,
    message: rawMsg || fallback,
  };
}
