import type {
  BookingDoc,
  CenterDoc,
  ClosureDoc,
  EquipmentDoc,
  ProcessDoc,
  TreatmentDoc,
  WorkerDoc,
} from "@in-and-out/domain";
import { dateRangeOverlaps, type DayShiftSlot } from "./madridTime.js";

export interface EquipmentInstallation {
  quantity: number;
  rooms: string[];
}

export interface ClosureBlocks {
  closedCenterIndexes: Set<number>;
  closedWorkerIndexes: Set<number>;
}

export interface SchedulingResourceIndex {
  treatmentById: Map<string, TreatmentDoc>;
  workerByIndex: Map<number, WorkerDoc>;
  equipmentById: Map<string, EquipmentDoc>;
  treatmentsByProcessId: Map<number, readonly string[]>;
  bookingsByWorkerId: Map<string, BookingDoc[]>;
  bookingsByCenterIndex: Map<number, BookingDoc[]>;
  closedCenterIndexes: Set<number>;
  closedWorkerIndexes: Set<number>;
  requestedNeedsRoom: boolean;
  requestedEquipments: string[];
  requestedEquipmentSet: Set<string>;
}

export function resolveBookingTreatmentIds(
  booking: BookingDoc,
  treatmentsByProcessId: ReadonlyMap<number, readonly string[]>,
): readonly string[] {
  if (booking.treatments.length > 0) return booking.treatments;
  return treatmentsByProcessId.get(booking.processId) ?? [];
}

export function anyTreatmentNeedsRoom(
  ids: readonly string[],
  treatmentById: ReadonlyMap<string, TreatmentDoc>,
): boolean {
  return ids.some((id) => treatmentById.get(id)?.needRoom === true);
}

export function getTreatmentsEquipmentIds(
  ids: readonly string[],
  treatmentById: ReadonlyMap<string, TreatmentDoc>,
): string[] {
  const result: string[] = [];
  for (const id of ids) {
    const tr = treatmentById.get(id);
    if (!tr) continue;
    for (const eq of tr.equipments) {
      result.push(eq);
    }
  }
  return result;
}

export function getCenterInstallationForEquipments(
  equipmentIds: readonly string[],
  equipmentById: ReadonlyMap<string, EquipmentDoc>,
  centerId: string,
): EquipmentInstallation {
  for (const eqId of equipmentIds) {
    const eq = equipmentById.get(eqId);
    if (!eq) continue;
    const installation = eq.installations.find((inst) => inst.centerId === centerId);
    if (installation) {
      return { quantity: installation.quantity, rooms: [...installation.rooms] };
    }
  }
  return { quantity: 0, rooms: [] };
}

function applyClosureToBlocks(
  closure: ClosureDoc,
  centers: readonly CenterDoc[],
  blocks: ClosureBlocks,
): void {
  if (closure.type !== "holiday" && closure.type !== "exception") {
    if (closure.centerIndex !== undefined) {
      blocks.closedCenterIndexes.add(closure.centerIndex);
      return;
    }
    if (closure.workerIndex === undefined) {
      for (const center of centers) {
        blocks.closedCenterIndexes.add(center.index);
      }
    }
    return;
  }

  const blocksWorker =
    (closure.type === "holiday" && closure.status === "accepted") || closure.type === "exception";
  if (blocksWorker && closure.workerIndex !== undefined) {
    blocks.closedWorkerIndexes.add(closure.workerIndex);
  }
}

export function collectClosureBlocks(params: {
  closures: readonly ClosureDoc[];
  centers: readonly CenterDoc[];
  dayStartMs: number;
  dayEndMs: number;
}): ClosureBlocks {
  const { closures, centers, dayStartMs, dayEndMs } = params;
  const blocks: ClosureBlocks = {
    closedCenterIndexes: new Set<number>(),
    closedWorkerIndexes: new Set<number>(),
  };

  for (const closure of closures) {
    if (!dateRangeOverlaps(dayStartMs, dayEndMs + 1, closure.from, closure.to + 1)) continue;
    applyClosureToBlocks(closure, centers, blocks);
  }

  return blocks;
}

function indexDayBookings(params: {
  bookings: readonly BookingDoc[];
  daySlots: readonly DayShiftSlot[];
  workerById: ReadonlyMap<string, WorkerDoc>;
  dayStartMs: number;
  dayEndMs: number;
}): {
  bookingsByWorkerId: Map<string, BookingDoc[]>;
  bookingsByCenterIndex: Map<number, BookingDoc[]>;
} {
  const { bookings, daySlots, workerById, dayStartMs, dayEndMs } = params;
  const dayBookings = bookings.filter((b) =>
    dateRangeOverlaps(dayStartMs, dayEndMs + 1, b.start, b.end),
  );

  const bookingsByWorkerId = new Map<string, BookingDoc[]>();
  for (const booking of dayBookings) {
    const list = bookingsByWorkerId.get(booking.workerId) ?? [];
    list.push(booking);
    bookingsByWorkerId.set(booking.workerId, list);
  }

  const centerIndexByWorkerIndex = new Map<number, number>();
  for (const slot of daySlots) {
    if (!centerIndexByWorkerIndex.has(slot.workerIndex)) {
      centerIndexByWorkerIndex.set(slot.workerIndex, slot.centerIndex);
    }
  }

  const bookingsByCenterIndex = new Map<number, BookingDoc[]>();
  for (const booking of dayBookings) {
    const worker = workerById.get(booking.workerId);
    const centerIndex = worker ? centerIndexByWorkerIndex.get(worker.index) : undefined;
    if (centerIndex === undefined) continue;
    const list = bookingsByCenterIndex.get(centerIndex) ?? [];
    list.push(booking);
    bookingsByCenterIndex.set(centerIndex, list);
  }

  return { bookingsByWorkerId, bookingsByCenterIndex };
}

function indexActiveWorkers(workers: readonly WorkerDoc[]): {
  workerByIndex: Map<number, WorkerDoc>;
  workerById: Map<string, WorkerDoc>;
} {
  const workerByIndex = new Map<number, WorkerDoc>();
  const workerById = new Map<string, WorkerDoc>();
  for (const worker of workers) {
    if (worker.deleted || worker.isWaitingList) continue;
    workerByIndex.set(worker.index, worker);
    workerById.set(worker.id, worker);
  }
  return { workerByIndex, workerById };
}

function indexEquipmentsById(equipments: readonly EquipmentDoc[]): Map<string, EquipmentDoc> {
  const equipmentById = new Map<string, EquipmentDoc>();
  for (const eq of equipments) {
    if (!eq.deleted) {
      equipmentById.set(eq.id, eq);
    }
  }
  return equipmentById;
}

function indexTreatmentsByProcessId(
  processes: readonly ProcessDoc[],
): Map<number, readonly string[]> {
  const treatmentsByProcessId = new Map<number, readonly string[]>();
  for (const proc of processes) {
    if (!proc.deleted) {
      treatmentsByProcessId.set(proc.processId, proc.treatments);
    }
  }
  return treatmentsByProcessId;
}

export function buildSchedulingResourceIndex(params: {
  treatmentIds: readonly string[];
  treatmentById: Map<string, TreatmentDoc>;
  centers: readonly CenterDoc[];
  workers: readonly WorkerDoc[];
  equipments: readonly EquipmentDoc[];
  processes: readonly ProcessDoc[];
  closures: readonly ClosureDoc[];
  bookings: readonly BookingDoc[];
  daySlots: readonly DayShiftSlot[];
  dayStartMs: number;
  dayEndMs: number;
}): SchedulingResourceIndex {
  const { closedCenterIndexes, closedWorkerIndexes } = collectClosureBlocks({
    closures: params.closures,
    centers: params.centers,
    dayStartMs: params.dayStartMs,
    dayEndMs: params.dayEndMs,
  });

  const { workerByIndex, workerById } = indexActiveWorkers(params.workers);
  const equipmentById = indexEquipmentsById(params.equipments);
  const treatmentsByProcessId = indexTreatmentsByProcessId(params.processes);

  const { bookingsByWorkerId, bookingsByCenterIndex } = indexDayBookings({
    bookings: params.bookings,
    daySlots: params.daySlots,
    workerById,
    dayStartMs: params.dayStartMs,
    dayEndMs: params.dayEndMs,
  });

  const requestedNeedsRoom = anyTreatmentNeedsRoom(params.treatmentIds, params.treatmentById);
  const requestedEquipments = getTreatmentsEquipmentIds(params.treatmentIds, params.treatmentById);

  return {
    treatmentById: params.treatmentById,
    workerByIndex,
    equipmentById,
    treatmentsByProcessId,
    bookingsByWorkerId,
    bookingsByCenterIndex,
    closedCenterIndexes,
    closedWorkerIndexes,
    requestedNeedsRoom,
    requestedEquipments,
    requestedEquipmentSet: new Set(requestedEquipments),
  };
}

export function hasAvailableRoom(params: {
  center: CenterDoc;
  centerBookings: readonly BookingDoc[];
  slotStartMs: number;
  slotEndMs: number;
  index: SchedulingResourceIndex;
}): boolean {
  const { center, centerBookings, slotStartMs, slotEndMs, index } = params;
  const totalRooms = center.rooms.length;
  if (totalRooms <= 0) return false;

  let occupiedRooms = 0;
  for (const booking of centerBookings) {
    if (!dateRangeOverlaps(booking.start, booking.end, slotStartMs, slotEndMs)) continue;
    const bookingTreatments = resolveBookingTreatmentIds(booking, index.treatmentsByProcessId);
    if (anyTreatmentNeedsRoom(bookingTreatments, index.treatmentById)) {
      occupiedRooms += 1;
    }
  }

  return occupiedRooms < totalRooms;
}

function exhaustsExclusiveRoom(params: {
  bookingEquipments: readonly string[];
  remainingExclusiveRooms: string[];
  equipmentById: ReadonlyMap<string, EquipmentDoc>;
  centerId: string;
}): boolean {
  const { bookingEquipments, remainingExclusiveRooms, equipmentById, centerId } = params;
  if (bookingEquipments.length === 0 || remainingExclusiveRooms.length === 0) {
    return false;
  }

  const otherInstall = getCenterInstallationForEquipments(
    bookingEquipments,
    equipmentById,
    centerId,
  );
  if (otherInstall.rooms.length !== 1) return false;

  const roomIdx = remainingExclusiveRooms.indexOf(otherInstall.rooms[0]!);
  if (roomIdx === -1) return false;

  remainingExclusiveRooms.splice(roomIdx, 1);
  return remainingExclusiveRooms.length === 0;
}

export function hasAvailableEquipment(params: {
  centerId: string;
  installation: EquipmentInstallation;
  centerBookings: readonly BookingDoc[];
  slotStartMs: number;
  slotEndMs: number;
  index: SchedulingResourceIndex;
}): boolean {
  const { centerId, installation, centerBookings, slotStartMs, slotEndMs, index } = params;
  let usedEquipments = 0;
  const remainingExclusiveRooms = [...installation.rooms];

  for (const booking of centerBookings) {
    if (!dateRangeOverlaps(booking.start, booking.end, slotStartMs, slotEndMs)) continue;
    const bookingTreatments = resolveBookingTreatmentIds(booking, index.treatmentsByProcessId);
    const bookingEquipments = getTreatmentsEquipmentIds(bookingTreatments, index.treatmentById);

    if (bookingEquipments.some((eqId) => index.requestedEquipmentSet.has(eqId))) {
      usedEquipments += 1;
      if (usedEquipments >= installation.quantity) return false;
    }

    const roomsExhausted = exhaustsExclusiveRoom({
      bookingEquipments,
      remainingExclusiveRooms,
      equipmentById: index.equipmentById,
      centerId,
    });
    if (roomsExhausted) return false;
  }

  return true;
}
