import type {
  DesktopCommunicationAction,
  DesktopCommunicationCenterOption,
  DesktopCommunicationDraft,
  LegacyCenterId,
} from "@in-and-out/domain";
import { formatShortSpanishDate, getMadridDateTimeParts } from "../cashDateUtils";

export type TemplateSelection =
  | { kind: "googleReview"; centerId: LegacyCenterId; centerLabel: string }
  | { kind: "privacyEmail" }
  | { kind: "atRiskEmail" }
  | { kind: "customEmail" };

export function resolveTemplateSelection(
  templateKey: string,
  centers: readonly DesktopCommunicationCenterOption[],
): TemplateSelection {
  if (templateKey.startsWith("googleReview:")) {
    const centerId = templateKey.slice("googleReview:".length) as LegacyCenterId;
    const center = centers.find((c) => c.id === centerId);
    if (center) {
      return { kind: "googleReview", centerId: center.id, centerLabel: center.label };
    }
  }
  if (templateKey === "atRiskEmail") {
    return { kind: "atRiskEmail" };
  }
  if (templateKey === "customEmail") {
    return { kind: "customEmail" };
  }
  return { kind: "privacyEmail" };
}

export function buildCommunicationDraft(
  selection: TemplateSelection,
  customSubject: string,
  customHtml: string,
): DesktopCommunicationDraft | null {
  if (selection.kind === "googleReview") {
    return { action: "googleReview", centerId: selection.centerId };
  }
  if (selection.kind === "privacyEmail") {
    return { action: "privacyEmail" };
  }
  if (selection.kind === "atRiskEmail") {
    return { action: "atRiskEmail" };
  }
  const subject = customSubject.trim();
  const html = customHtml.trim();
  if (!subject || !html) return null;
  return { action: "customEmail", subject, html };
}

export function formatTemplateDisplayName(
  selection: TemplateSelection,
  customSubject: string,
): string {
  if (selection.kind === "googleReview") return `Valoración centro "${selection.centerLabel}"`;
  if (selection.kind === "privacyEmail") return "Informativa privacidad";
  if (selection.kind === "atRiskEmail") return "Clienta en riesgo (Te echamos de menos)";
  return `Comunicación personalizada ("${customSubject.trim()}")`;
}

export function formatCommunicationDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "—";
  const parts = getMadridDateTimeParts(timestampMs);
  return `${formatShortSpanishDate(parts.dateStr)} · ${parts.timeStr}`;
}

export function getActionBadgeLabel(action: DesktopCommunicationAction): string {
  switch (action) {
    case "googleReview":
      return "Valoración";
    case "privacyEmail":
      return "Privacidad";
    case "atRiskEmail":
      return "Reactivación";
    case "customEmail":
      return "Personalizado";
    case "dayBill":
      return "Factura";
  }
}

export function getActionBadgeClass(action: DesktopCommunicationAction): string {
  switch (action) {
    case "googleReview":
      return "bg-[#d3edc4] text-[#36671b]";
    case "privacyEmail":
      return "bg-sky-100 text-sky-800";
    case "atRiskEmail":
      return "bg-amber-100 text-amber-900";
    case "dayBill":
      return "bg-amber-100 text-amber-900";
    case "customEmail":
      return "bg-stone-200 text-stone-800";
  }
}
