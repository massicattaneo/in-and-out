import type { BookingDoc, CenterDoc, WorkerDoc } from "@in-and-out/domain";
import {
  getCenterInstallationForEquipments,
  hasAvailableEquipment,
  hasAvailableRoom,
  type EquipmentInstallation,
  type SchedulingResourceIndex,
} from "./availabilityConstraints.js";
import { dateRangeOverlaps, madridLocalToUtcMs, type DayShiftSlot } from "./madridTime.js";

const SLOT_STEP_MINUTES = 15;
const MIN_BOOKING_LEAD_MS = 10 * 60 * 1000;

export interface CandidateWorkerSlot {
  center: CenterDoc;
  worker: WorkerDoc;
  start: number;
  end: number;
  durationMinutes: number;
}

export interface CenterSlotAggregate {
  start: number;
  end: number;
  durationMinutes: number;
  count: number;
}

interface EligibleShiftAssignment {
  center: CenterDoc;
  worker: WorkerDoc;
  durationMinutes: number;
  installation: EquipmentInstallation | null;
}

function computeWorkerRoundedDurationMinutes(
  worker: WorkerDoc,
  treatmentIds: readonly string[],
): number | null {
  const workerDurationById = new Map<string, number>();
  for (const cap of worker.treatments) {
    workerDurationById.set(cap.id, cap.duration);
  }

  let rawDurationMinutes = 0;
  for (const trId of treatmentIds) {
    const dur = workerDurationById.get(trId);
    if (dur === undefined) return null;
    rawDurationMinutes += dur;
  }
  if (rawDurationMinutes <= 0) return null;

  return Math.ceil(rawDurationMinutes / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
}

function isCandidateQuarterAvailable(params: {
  center: CenterDoc;
  installation: EquipmentInstallation | null;
  workerBookings: readonly BookingDoc[];
  centerBookings: readonly BookingDoc[];
  slotStartMs: number;
  slotEndMs: number;
  index: SchedulingResourceIndex;
}): boolean {
  const { center, installation, workerBookings, centerBookings, slotStartMs, slotEndMs, index } =
    params;

  const workerBusy = workerBookings.some((b) =>
    dateRangeOverlaps(slotStartMs, slotEndMs, b.start, b.end),
  );
  if (workerBusy) return false;

  if (index.requestedNeedsRoom) {
    const roomOpen = hasAvailableRoom({
      center,
      centerBookings,
      slotStartMs,
      slotEndMs,
      index,
    });
    if (!roomOpen) return false;
  }

  if (index.requestedEquipments.length > 0 && installation) {
    return hasAvailableEquipment({
      centerId: center.id,
      installation,
      centerBookings,
      slotStartMs,
      slotEndMs,
      index,
    });
  }

  return true;
}

function recordAvailableSlot(params: {
  center: CenterDoc;
  worker: WorkerDoc;
  slotStartMs: number;
  slotEndMs: number;
  durationMinutes: number;
  candidates: CandidateWorkerSlot[];
  centerSlotsMap: Map<number, CenterSlotAggregate>;
}): void {
  const { center, worker, slotStartMs, slotEndMs, durationMinutes, candidates, centerSlotsMap } =
    params;

  candidates.push({
    center,
    worker,
    start: slotStartMs,
    end: slotEndMs,
    durationMinutes,
  });

  const existing = centerSlotsMap.get(slotStartMs);
  if (existing) {
    existing.count += 1;
    return;
  }
  centerSlotsMap.set(slotStartMs, {
    start: slotStartMs,
    end: slotEndMs,
    durationMinutes,
    count: 1,
  });
}

function resolveEligibleShiftAssignment(params: {
  shift: DayShiftSlot;
  treatmentIds: readonly string[];
  sortedCenters: readonly CenterDoc[];
  index: SchedulingResourceIndex;
}): EligibleShiftAssignment | null {
  const { shift, treatmentIds, sortedCenters, index } = params;
  if (index.closedCenterIndexes.has(shift.centerIndex)) return null;
  if (index.closedWorkerIndexes.has(shift.workerIndex)) return null;

  const center = sortedCenters.find((c) => c.index === shift.centerIndex);
  const worker = index.workerByIndex.get(shift.workerIndex);
  if (!center || !worker) return null;

  const durationMinutes = computeWorkerRoundedDurationMinutes(worker, treatmentIds);
  if (durationMinutes === null) return null;

  const requestedNeedsEquipment = index.requestedEquipments.length > 0;
  const installation = requestedNeedsEquipment
    ? getCenterInstallationForEquipments(index.requestedEquipments, index.equipmentById, center.id)
    : null;
  if (requestedNeedsEquipment && (!installation || installation.quantity <= 0)) return null;

  return { center, worker, durationMinutes, installation };
}

function collectShiftCandidates(params: {
  shift: DayShiftSlot;
  date: string;
  treatmentIds: readonly string[];
  minAllowedStartMs: number;
  sortedCenters: readonly CenterDoc[];
  index: SchedulingResourceIndex;
  candidates: CandidateWorkerSlot[];
  slotsMapByCenter: ReadonlyMap<number, Map<number, CenterSlotAggregate>>;
}): void {
  const { shift, date, treatmentIds, minAllowedStartMs, sortedCenters, index } = params;
  const assignment = resolveEligibleShiftAssignment({
    shift,
    treatmentIds,
    sortedCenters,
    index,
  });
  if (!assignment) return;

  const { center, worker, durationMinutes, installation } = assignment;
  const durationQuarters = durationMinutes / SLOT_STEP_MINUTES;
  const startQuarters = Math.ceil(shift.from * 4);
  const endQuarters = Math.floor(shift.to * 4);
  const workerBookings = index.bookingsByWorkerId.get(worker.id) ?? [];
  const centerBookings = index.bookingsByCenterIndex.get(center.index) ?? [];
  const centerSlotsMap = params.slotsMapByCenter.get(center.index)!;

  for (let q = startQuarters; q <= endQuarters - durationQuarters; q += 1) {
    const slotStartMs = madridLocalToUtcMs(date, q / 4);
    if (slotStartMs < minAllowedStartMs) continue;

    const slotEndMs = slotStartMs + durationMinutes * 60 * 1000;
    const available = isCandidateQuarterAvailable({
      center,
      installation,
      workerBookings,
      centerBookings,
      slotStartMs,
      slotEndMs,
      index,
    });
    if (!available) continue;

    recordAvailableSlot({
      center,
      worker,
      slotStartMs,
      slotEndMs,
      durationMinutes,
      candidates: params.candidates,
      centerSlotsMap,
    });
  }
}

export function collectDayCandidatesAndSlots(params: {
  date: string;
  treatmentIds: readonly string[];
  nowMs: number;
  sortedCenters: readonly CenterDoc[];
  daySlots: readonly DayShiftSlot[];
  index: SchedulingResourceIndex;
}): {
  candidates: CandidateWorkerSlot[];
  slotsMapByCenter: Map<number, Map<number, CenterSlotAggregate>>;
} {
  const minAllowedStartMs = params.nowMs + MIN_BOOKING_LEAD_MS;
  const candidates: CandidateWorkerSlot[] = [];
  const slotsMapByCenter = new Map<number, Map<number, CenterSlotAggregate>>();

  for (const center of params.sortedCenters) {
    slotsMapByCenter.set(center.index, new Map());
  }

  for (const shift of params.daySlots) {
    collectShiftCandidates({
      shift,
      date: params.date,
      treatmentIds: params.treatmentIds,
      minAllowedStartMs,
      sortedCenters: params.sortedCenters,
      index: params.index,
      candidates,
      slotsMapByCenter,
    });
  }

  return { candidates, slotsMapByCenter };
}
