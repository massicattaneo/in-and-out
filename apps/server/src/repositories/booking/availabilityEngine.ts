import {
  bookingAvailabilityResponseSchema,
  type BookingAvailabilityResponse,
  type BookingCenterAvailability,
  type BookingDoc,
  type BookingSlot,
  type CalendarDoc,
  type CenterDoc,
  type ClosureDoc,
  type EquipmentDoc,
  type ProcessDoc,
  type TreatmentDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import { buildSchedulingResourceIndex } from "./availabilityConstraints.js";
import {
  getMadridDateParts,
  getMadridDayRange,
  resolveDayCalendarSlots,
  type DayShiftSlot,
} from "./madridTime.js";
import {
  collectDayCandidatesAndSlots,
  type CandidateWorkerSlot,
  type CenterSlotAggregate,
} from "./shiftCandidateCollector.js";

export type { CandidateWorkerSlot } from "./shiftCandidateCollector.js";

export interface ComputeBookingAvailabilityInput {
  date: string;
  treatmentIds: readonly string[];
  nowMs?: number;
  bookingOnlineEnabled: boolean;
  centers: readonly CenterDoc[];
  treatments: readonly TreatmentDoc[];
  workers: readonly WorkerDoc[];
  equipments: readonly EquipmentDoc[];
  processes: readonly ProcessDoc[];
  calendars: readonly CalendarDoc[];
  closures: readonly ClosureDoc[];
  bookings: readonly BookingDoc[];
}

export interface ComputedAvailabilityResult {
  response: BookingAvailabilityResponse;
  requestedTreatments: TreatmentDoc[];
  candidates: CandidateWorkerSlot[];
}

function buildEmptyAvailabilityResult(
  date: string,
  bookingOnlineEnabled: boolean,
  sortedCenters: readonly CenterDoc[],
): ComputedAvailabilityResult {
  return {
    response: bookingAvailabilityResponseSchema.parse({
      date,
      bookingOnlineEnabled,
      totalDurationMinutes: 0,
      centers: sortedCenters.map((center) => ({
        centerId: center.id,
        centerIndex: center.index,
        closed: false,
        slots: [],
      })),
    }),
    requestedTreatments: [],
    candidates: [],
  };
}

function resolveRequestedTreatments(
  treatmentIds: readonly string[],
  treatmentById: ReadonlyMap<string, TreatmentDoc>,
): TreatmentDoc[] | null {
  const requestedTreatments: TreatmentDoc[] = [];
  for (const id of treatmentIds) {
    const tr = treatmentById.get(id);
    if (!tr || !tr.active || tr.deleted || !tr.canBookOnline) {
      return null;
    }
    requestedTreatments.push(tr);
  }
  return requestedTreatments;
}

function buildCenterAvailabilityResponses(params: {
  sortedCenters: readonly CenterDoc[];
  daySlots: readonly DayShiftSlot[];
  closedCenterIndexes: ReadonlySet<number>;
  slotsMapByCenter: ReadonlyMap<number, Map<number, CenterSlotAggregate>>;
}): BookingCenterAvailability[] {
  const { sortedCenters, daySlots, closedCenterIndexes, slotsMapByCenter } = params;

  return sortedCenters.map((center) => {
    const slotsMap = slotsMapByCenter.get(center.index)!;
    const hasShiftThatDay = daySlots.some((s) => s.centerIndex === center.index);
    const isClosed = closedCenterIndexes.has(center.index) || !hasShiftThatDay;

    const slots: BookingSlot[] = Array.from(slotsMap.values())
      .sort((a, b) => a.start - b.start)
      .map((entry) => ({
        start: entry.start,
        end: entry.end,
        durationMinutes: entry.durationMinutes,
        timeLabel: getMadridDateParts(entry.start).timeLabel,
        endTimeLabel: getMadridDateParts(entry.end).timeLabel,
        availableCount: entry.count,
      }));

    return {
      centerId: center.id,
      centerIndex: center.index,
      closed: isClosed,
      slots,
    };
  });
}

export function computeBookingAvailabilityWithCandidates(
  input: ComputeBookingAvailabilityInput,
): ComputedAvailabilityResult {
  const nowMs = input.nowMs ?? Date.now();
  const { dayStartMs, dayEndMs } = getMadridDayRange(input.date);

  const sortedCenters = [...input.centers]
    .filter((c) => !c.closed && c.physical)
    .sort((a, b) => a.index - b.index);

  if (!input.bookingOnlineEnabled) {
    return buildEmptyAvailabilityResult(input.date, false, sortedCenters);
  }

  const treatmentById = new Map<string, TreatmentDoc>(input.treatments.map((tr) => [tr.id, tr]));
  const requestedTreatments = resolveRequestedTreatments(input.treatmentIds, treatmentById);
  if (!requestedTreatments) {
    return buildEmptyAvailabilityResult(input.date, true, sortedCenters);
  }

  const averageDurationMinutes = requestedTreatments.reduce(
    (sum, tr) => sum + tr.averageDuration,
    0,
  );
  const daySlots = resolveDayCalendarSlots(input.calendars, input.date);
  const index = buildSchedulingResourceIndex({
    treatmentIds: input.treatmentIds,
    treatmentById,
    centers: input.centers,
    workers: input.workers,
    equipments: input.equipments,
    processes: input.processes,
    closures: input.closures,
    bookings: input.bookings,
    daySlots,
    dayStartMs,
    dayEndMs,
  });

  const { candidates, slotsMapByCenter } = collectDayCandidatesAndSlots({
    date: input.date,
    treatmentIds: input.treatmentIds,
    nowMs,
    sortedCenters,
    daySlots,
    index,
  });

  const centerResults = buildCenterAvailabilityResponses({
    sortedCenters,
    daySlots,
    closedCenterIndexes: index.closedCenterIndexes,
    slotsMapByCenter,
  });

  return {
    response: bookingAvailabilityResponseSchema.parse({
      date: input.date,
      bookingOnlineEnabled: true,
      totalDurationMinutes: averageDurationMinutes,
      centers: centerResults,
    }),
    requestedTreatments,
    candidates,
  };
}

/** Computes available 15-minute booking slots per center for a set of treatments on a Madrid date. */
export function computeBookingAvailability(
  input: ComputeBookingAvailabilityInput,
): BookingAvailabilityResponse {
  return computeBookingAvailabilityWithCandidates(input).response;
}
