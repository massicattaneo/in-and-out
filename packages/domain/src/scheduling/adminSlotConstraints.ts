import type {
  DesktopBookingCenter,
  DesktopBookingDayShift,
  DesktopBookingEquipment,
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingTreatment,
  DesktopBookingWorker,
} from "../schemas/desktopBookings.js";
import { adminRangesOverlap } from "./adminMadridTime.js";

export type AdminAvailabilityBooking = Pick<
  DesktopBookingEvent,
  "id" | "workerId" | "start" | "end" | "processId" | "treatments"
>;

export interface CenterEquipmentInstallation {
  quantity: number;
  rooms: string[];
}

export interface AvailabilityScheduleIndex {
  treatmentById: ReadonlyMap<string, DesktopBookingTreatment>;
  equipmentById: ReadonlyMap<string, DesktopBookingEquipment>;
  centerByIndex: ReadonlyMap<number, DesktopBookingCenter>;
  workerShiftByIndex: ReadonlyMap<number, DesktopBookingDayShift>;
  activeBookings: readonly AdminAvailabilityBooking[];
  centerBookingsByIndex: ReadonlyMap<number, readonly AdminAvailabilityBooking[]>;
  requiresRoom: boolean;
  requiredEquipmentIds: readonly string[];
  requiredEquipmentSet: ReadonlySet<string>;
}

export function resolveBookingTreatments(
  booking: Pick<DesktopBookingEvent, "treatments" | "processId">,
  processes: readonly Pick<DesktopBookingProcess, "processId" | "treatments">[],
): readonly string[] {
  if (booking.treatments.length > 0) return booking.treatments;
  return processes.find((p) => p.processId === booking.processId)?.treatments ?? [];
}

export function getTreatmentsEquipments(
  ids: readonly string[],
  treatmentById: ReadonlyMap<string, DesktopBookingTreatment>,
): string[] {
  const res: string[] = [];
  for (const id of ids) {
    const tr = treatmentById.get(id);
    if (!tr) continue;
    for (const eq of tr.equipments) res.push(eq);
  }
  return res;
}

export function getCenterEqInstallation(
  equipmentIds: readonly string[],
  equipmentById: ReadonlyMap<string, DesktopBookingEquipment>,
  centerId: string,
): CenterEquipmentInstallation {
  for (const eqId of equipmentIds) {
    const eq = equipmentById.get(eqId);
    if (!eq) continue;
    const inst = eq.installations.find((i) => i.centerId === centerId);
    if (inst) return { quantity: inst.quantity, rooms: [...inst.rooms] };
  }
  return { quantity: 0, rooms: [] };
}

function indexWorkerShifts(
  dayShifts: readonly DesktopBookingDayShift[],
): Map<number, DesktopBookingDayShift> {
  const workerShiftByIndex = new Map<number, DesktopBookingDayShift>();
  for (const shift of dayShifts) {
    if (!workerShiftByIndex.has(shift.workerIndex)) {
      workerShiftByIndex.set(shift.workerIndex, shift);
    }
  }
  return workerShiftByIndex;
}

function indexCenterBookings(
  activeBookings: readonly AdminAvailabilityBooking[],
  workers: readonly DesktopBookingWorker[],
  workerShiftByIndex: ReadonlyMap<number, DesktopBookingDayShift>,
): Map<number, AdminAvailabilityBooking[]> {
  const centerBookingsByIndex = new Map<number, AdminAvailabilityBooking[]>();
  const workerById = new Map(workers.map((w) => [w.id, w]));

  for (const booking of activeBookings) {
    const worker = workerById.get(booking.workerId);
    const shift = worker ? workerShiftByIndex.get(worker.index) : undefined;
    if (!shift) continue;
    const list = centerBookingsByIndex.get(shift.centerIndex) ?? [];
    list.push(booking);
    centerBookingsByIndex.set(shift.centerIndex, list);
  }

  return centerBookingsByIndex;
}

export function buildAvailabilityScheduleIndex(params: {
  treatmentIds: readonly string[];
  centers: readonly DesktopBookingCenter[];
  workers: readonly DesktopBookingWorker[];
  dayShifts: readonly DesktopBookingDayShift[];
  bookings: readonly AdminAvailabilityBooking[];
  treatments: readonly DesktopBookingTreatment[];
  equipments: readonly DesktopBookingEquipment[];
}): AvailabilityScheduleIndex {
  const treatmentById = new Map(params.treatments.map((t) => [t.id, t]));
  const equipmentById = new Map(params.equipments.map((e) => [e.id, e]));
  const centerByIndex = new Map(params.centers.map((c) => [c.index, c]));
  const activeBookings = params.bookings.filter((b) => b.processId !== 96);
  const workerShiftByIndex = indexWorkerShifts(params.dayShifts);
  const centerBookingsByIndex = indexCenterBookings(
    activeBookings,
    params.workers,
    workerShiftByIndex,
  );
  const requiresRoom = params.treatmentIds.some((id) => treatmentById.get(id)?.needRoom === true);
  const requiredEquipmentIds = getTreatmentsEquipments(params.treatmentIds, treatmentById);

  return {
    treatmentById,
    equipmentById,
    centerByIndex,
    workerShiftByIndex,
    activeBookings,
    centerBookingsByIndex,
    requiresRoom,
    requiredEquipmentIds,
    requiredEquipmentSet: new Set(requiredEquipmentIds),
  };
}

function isRoomCapacityBlocked(params: {
  totalRooms: number;
  overlappingBookings: readonly AdminAvailabilityBooking[];
  processes: readonly DesktopBookingProcess[];
  treatmentById: ReadonlyMap<string, DesktopBookingTreatment>;
}): boolean {
  let remainingRooms = params.totalRooms;
  if (remainingRooms <= 0) return true;

  for (const booking of params.overlappingBookings) {
    const bookingTreatmentIds = resolveBookingTreatments(booking, params.processes);
    const usesRoom = bookingTreatmentIds.some(
      (id) => params.treatmentById.get(id)?.needRoom === true,
    );
    if (!usesRoom) continue;
    remainingRooms -= 1;
    if (remainingRooms <= 0) return true;
  }

  return false;
}

function consumeDedicatedEquipmentRoom(params: {
  remainingRooms: string[];
  bookingEquipmentIds: readonly string[];
  equipmentById: ReadonlyMap<string, DesktopBookingEquipment>;
  centerId: string;
}): boolean {
  const { remainingRooms, bookingEquipmentIds, equipmentById, centerId } = params;
  if (bookingEquipmentIds.length === 0 || remainingRooms.length === 0) return false;

  const otherInstall = getCenterEqInstallation(bookingEquipmentIds, equipmentById, centerId);
  if (otherInstall.rooms.length !== 1) return false;

  const dedicatedRoom = otherInstall.rooms[0];
  if (dedicatedRoom === undefined) return false;

  const roomIdx = remainingRooms.indexOf(dedicatedRoom);
  if (roomIdx === -1) return false;

  remainingRooms.splice(roomIdx, 1);
  return remainingRooms.length === 0;
}

function isEquipmentAvailabilityBlocked(params: {
  centerId: string;
  installation: CenterEquipmentInstallation;
  requiredEquipmentSet: ReadonlySet<string>;
  overlappingBookings: readonly AdminAvailabilityBooking[];
  processes: readonly DesktopBookingProcess[];
  treatmentById: ReadonlyMap<string, DesktopBookingTreatment>;
  equipmentById: ReadonlyMap<string, DesktopBookingEquipment>;
}): boolean {
  let usedEquipmentCount = 0;
  const remainingRooms = [...params.installation.rooms];

  for (const booking of params.overlappingBookings) {
    const bookingTreatmentIds = resolveBookingTreatments(booking, params.processes);
    const bookingEquipmentIds = getTreatmentsEquipments(bookingTreatmentIds, params.treatmentById);

    if (bookingEquipmentIds.some((eqId) => params.requiredEquipmentSet.has(eqId))) {
      usedEquipmentCount += 1;
      if (usedEquipmentCount >= params.installation.quantity) return true;
    }

    const roomExhausted = consumeDedicatedEquipmentRoom({
      remainingRooms,
      bookingEquipmentIds,
      equipmentById: params.equipmentById,
      centerId: params.centerId,
    });
    if (roomExhausted) return true;
  }

  return false;
}

export function isSlotAvailable(params: {
  slotStartMs: number;
  slotEndMs: number;
  center: DesktopBookingCenter;
  workerBookings: readonly AdminAvailabilityBooking[];
  centerBookings: readonly AdminAvailabilityBooking[];
  installation: CenterEquipmentInstallation | null;
  schedule: AvailabilityScheduleIndex;
  processes: readonly DesktopBookingProcess[];
}): boolean {
  const {
    slotStartMs,
    slotEndMs,
    center,
    workerBookings,
    centerBookings,
    installation,
    schedule,
    processes,
  } = params;

  const workerBusy = workerBookings.some((b) =>
    adminRangesOverlap(slotStartMs, slotEndMs, b.start, b.end),
  );
  if (workerBusy) return false;

  if (!schedule.requiresRoom && installation === null) return true;

  const overlappingCenterBookings = centerBookings.filter((b) =>
    adminRangesOverlap(b.start, b.end, slotStartMs, slotEndMs),
  );

  if (
    schedule.requiresRoom &&
    isRoomCapacityBlocked({
      totalRooms: center.rooms.length,
      overlappingBookings: overlappingCenterBookings,
      processes,
      treatmentById: schedule.treatmentById,
    })
  ) {
    return false;
  }

  if (
    installation !== null &&
    isEquipmentAvailabilityBlocked({
      centerId: center.id,
      installation,
      requiredEquipmentSet: schedule.requiredEquipmentSet,
      overlappingBookings: overlappingCenterBookings,
      processes,
      treatmentById: schedule.treatmentById,
      equipmentById: schedule.equipmentById,
    })
  ) {
    return false;
  }

  return true;
}
