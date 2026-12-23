import type {
  AppLocale,
  BookingAvailabilityResponse,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import {
  getMadridTodayCalendar,
  pickLocalized,
  type AiBookingProposal,
  type AiBookingProposalCenter,
  type AiChatAvailabilityLoader,
  type AiGiftProposal,
  type AiGiftProposalTreatment,
  type CatalogSnapshot,
  type LlmMetaOutput,
} from "./contracts.js";

function selectBookableTreatments(
  treatmentIds: readonly string[],
  allTreatments: readonly PublicTreatment[],
): PublicTreatment[] {
  const treatmentById = new Map<string, PublicTreatment>(allTreatments.map((t) => [t.id, t]));
  const validTreatments: PublicTreatment[] = [];
  const seen = new Set<string>();
  for (const id of treatmentIds) {
    if (seen.has(id)) continue;
    const item = treatmentById.get(id);
    if (!item || !item.canBookOnline) continue;
    seen.add(id);
    validTreatments.push(item);
  }
  return validTreatments;
}

function buildSortedProposalCenters(
  availabilityCenters: BookingAvailabilityResponse["centers"],
  centerById: ReadonlyMap<string, PublicCenter>,
  preferredCenterId: string | undefined,
): AiBookingProposalCenter[] {
  return availabilityCenters
    .map((center) => {
      const catalogCenter = centerById.get(center.centerId);
      return {
        centerId: center.centerId,
        centerLabel: catalogCenter?.label ?? center.centerId,
        centerAddress: catalogCenter?.address ?? "",
        closed: center.closed,
        slots: center.slots.map((slot) => ({
          start: slot.start,
          end: slot.end,
          timeLabel: slot.timeLabel,
          endTimeLabel: slot.endTimeLabel,
        })),
      };
    })
    .sort((a, b) => {
      if (preferredCenterId && a.centerId === preferredCenterId) return -1;
      if (preferredCenterId && b.centerId === preferredCenterId) return 1;
      return b.slots.length - a.slots.length;
    });
}

export async function resolveBookingProposal(
  bookingLookup: LlmMetaOutput["bookingLookup"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  fetchAvailability: AiChatAvailabilityLoader,
): Promise<AiBookingProposal | undefined> {
  if (!bookingLookup) return undefined;
  const date = bookingLookup.date?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  if (date < getMadridTodayCalendar().dateStr) return undefined;

  const validTreatments = selectBookableTreatments(bookingLookup.treatmentIds, snapshot.treatments);
  if (validTreatments.length === 0) return undefined;

  const availability = await fetchAvailability(
    date,
    validTreatments.map((t) => t.id),
  );
  const centerById = new Map<string, PublicCenter>(snapshot.centers.map((c) => [c.id, c]));
  const preferredCenterId =
    bookingLookup.centerId && centerById.has(bookingLookup.centerId)
      ? bookingLookup.centerId
      : undefined;

  const treatments = validTreatments.map((tr) => ({
    id: tr.id,
    title: pickLocalized(tr.title, tr.translations?.en.title, locale),
    price: tr.promoPrice ?? tr.price,
    durationMinutes: tr.averageDuration,
  }));

  return {
    date: availability.date,
    bookingOnlineEnabled: availability.bookingOnlineEnabled,
    totalDurationMinutes:
      availability.totalDurationMinutes ||
      treatments.reduce((sum, tr) => sum + tr.durationMinutes, 0),
    totalPrice: treatments.reduce((sum, tr) => sum + tr.price, 0),
    treatments,
    preferredCenterId,
    timePreference: bookingLookup.timePreference ?? undefined,
    centers: buildSortedProposalCenters(availability.centers, centerById, preferredCenterId),
  };
}

function selectGiftTreatments(
  treatmentIds: readonly string[],
  allTreatments: readonly PublicTreatment[],
  locale: AppLocale,
): AiGiftProposalTreatment[] {
  const treatmentById = new Map<string, PublicTreatment>(allTreatments.map((t) => [t.id, t]));
  const treatments: AiGiftProposalTreatment[] = [];
  for (const id of treatmentIds) {
    const item = treatmentById.get(id);
    if (!item) continue;
    treatments.push({
      id: item.id,
      title: pickLocalized(item.title, item.translations?.en.title, locale),
      subtitle: pickLocalized(item.type, item.translations?.en.type, locale),
      price: item.promoPrice ?? item.price,
      durationMinutes: item.averageDuration,
    });
  }
  return treatments;
}

function normalizeGiftCredit(rawCredit: number | null | undefined): number {
  if (typeof rawCredit !== "number" || !Number.isFinite(rawCredit) || rawCredit <= 0) {
    return 0;
  }
  return Math.round(rawCredit);
}

export function resolveGiftProposal(
  rawGift: LlmMetaOutput["giftProposal"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
): AiGiftProposal | undefined {
  if (!rawGift) return undefined;
  const treatments = selectGiftTreatments(rawGift.treatmentIds, snapshot.treatments, locale);
  const credit = normalizeGiftCredit(rawGift.credit);
  if (treatments.length === 0 && credit < 10) return undefined;

  return {
    treatments,
    credit,
    recipientName: rawGift.recipientName?.trim() ?? "",
    message: rawGift.message?.trim() ?? "",
    totalPrice: treatments.reduce((sum, tr) => sum + tr.price, 0) + credit,
  };
}
