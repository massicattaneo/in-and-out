import type {
  DesktopBookingCenter,
  DesktopBookingDayShift,
  DesktopBookingEquipment,
  DesktopBookingProcess,
  DesktopBookingTreatment,
  DesktopBookingWorker,
} from "../schemas/desktopBookings.js";
import { adminMadridHourToUtcMs } from "./adminMadridTime.js";
import {
  buildAvailabilityScheduleIndex,
  getCenterEqInstallation,
  isSlotAvailable,
  type AdminAvailabilityBooking,
  type AvailabilityScheduleIndex,
  type CenterEquipmentInstallation,
} from "./adminSlotConstraints.js";

export {
  ADMIN_ENDING_HOUR,
  ADMIN_HOUR_TIME_SLOTS,
  ADMIN_STARTING_HOUR,
  ADMIN_TIME_SLOTS,
  adminMadridHourToUtcMs,
  adminRangesOverlap,
  adminUtcMsToMadridDecimalHour,
  formatAdminDecimalHour,
  getAdminMadridParts,
  type AdminMadridParts,
} from "./adminMadridTime.js";

/** Resolves the visual color `processId` for a booking based on its treatments/equipments/processId. */
export function resolveAdminEventProcessId(
  treatmentIds: readonly string[],
  rawProcessId: number,
  treatments: readonly Pick<DesktopBookingTreatment, "id" | "equipments">[],
  processes: readonly Pick<DesktopBookingProcess, "processId" | "treatments">[],
): number {
  const proc = processes.find((p) => p.processId === rawProcessId);
  const ids = treatmentIds.length > 0 ? treatmentIds : (proc?.treatments ?? []);

  const direct = processes.find((p) => p.treatments.some((t) => ids.includes(t)));
  if (direct) return direct.processId;

  const firstEq = ids
    .flatMap((id) => treatments.find((t) => t.id === id)?.equipments ?? [])
    .find(Boolean);
  if (!firstEq) return rawProcessId || 98;

  const eqTrtIds = new Set(
    treatments.filter((t) => t.equipments.includes(firstEq)).map((t) => t.id),
  );
  const eqProc = processes.find((p) => p.treatments.some((t) => eqTrtIds.has(t)));
  return eqProc ? eqProc.processId : rawProcessId || 98;
}

/** Resolves average duration in hours (rounded up to 15-min steps) for selected treatment IDs. */
export function getAdminTreatmentsAverageHours(
  treatmentIds: readonly string[],
  treatments: readonly Pick<DesktopBookingTreatment, "id" | "averageDuration">[],
): number {
  const totalMinutes = treatmentIds.reduce((sum, id) => {
    const tr = treatments.find((t) => t.id === id);
    return sum + (tr?.averageDuration ?? 0);
  }, 0);
  return totalMinutes / 60;
}

interface EligibleWorkerShift {
  worker: DesktopBookingWorker;
  shift: DesktopBookingDayShift;
  center: DesktopBookingCenter;
  effectiveDuration: number;
  installation: CenterEquipmentInstallation | null;
}

function computeWorkerTreatmentDurationHours(
  worker: DesktopBookingWorker,
  treatmentIds: readonly string[],
): number | null {
  let totalMinutes = 0;
  for (const treatmentId of treatmentIds) {
    const capability = worker.treatments.find((t) => t.id === treatmentId);
    if (!capability) return null;
    totalMinutes += capability.duration;
  }
  if (totalMinutes <= 0) return null;
  return Math.ceil(totalMinutes / 15) * 0.25;
}

function resolveRequiredCenterInstallation(
  schedule: AvailabilityScheduleIndex,
  centerId: string,
): CenterEquipmentInstallation | null | "unavailable" {
  if (schedule.requiredEquipmentIds.length === 0) return null;
  const installation = getCenterEqInstallation(
    schedule.requiredEquipmentIds,
    schedule.equipmentById,
    centerId,
  );
  return installation.quantity > 0 ? installation : "unavailable";
}

function resolveEligibleWorkerShift(params: {
  worker: DesktopBookingWorker;
  durationHours: number;
  treatmentIds: readonly string[];
  useWorkerTreatmentDuration: boolean;
  schedule: AvailabilityScheduleIndex;
}): EligibleWorkerShift | null {
  const { worker, durationHours, treatmentIds, useWorkerTreatmentDuration, schedule } = params;
  const shift = schedule.workerShiftByIndex.get(worker.index);
  if (!shift || shift.to <= shift.from) return null;

  const center = schedule.centerByIndex.get(shift.centerIndex);
  if (!center) return null;

  const effectiveDuration =
    useWorkerTreatmentDuration && treatmentIds.length > 0
      ? computeWorkerTreatmentDurationHours(worker, treatmentIds)
      : durationHours;
  if (effectiveDuration === null || effectiveDuration <= 0) return null;

  const installation = resolveRequiredCenterInstallation(schedule, center.id);
  if (installation === "unavailable") return null;

  return { worker, shift, center, effectiveDuration, installation };
}

function collectWorkerAvailableSlots(params: {
  eligible: EligibleWorkerShift;
  dateStr: string;
  schedule: AvailabilityScheduleIndex;
  processes: readonly DesktopBookingProcess[];
}): AdminAvailableSlot[] {
  const { eligible, dateStr, schedule, processes } = params;
  const { worker, shift, center, effectiveDuration, installation } = eligible;
  const workerBookings = schedule.activeBookings.filter((b) => b.workerId === worker.id);
  const centerBookings = schedule.centerBookingsByIndex.get(center.index) ?? [];
  const durationMs = Math.round(effectiveDuration * 60 * 60 * 1000);
  const slots: AdminAvailableSlot[] = [];

  for (let h = shift.from; h <= shift.to - effectiveDuration + 1e-6; h += 0.25) {
    const slotStartMs = adminMadridHourToUtcMs(dateStr, h);
    const slotEndMs = slotStartMs + durationMs;
    const available = isSlotAvailable({
      slotStartMs,
      slotEndMs,
      center,
      workerBookings,
      centerBookings,
      installation,
      schedule,
      processes,
    });
    if (!available) continue;

    slots.push({
      workerIndex: worker.index,
      centerIndex: center.index,
      startMs: slotStartMs,
      endMs: slotEndMs,
      durationHours: effectiveDuration,
    });
  }

  return slots;
}

export interface AdminAvailableSlot {
  workerIndex: number;
  centerIndex: number;
  startMs: number;
  endMs: number;
  durationHours: number;
}

/**
 * Computes available start slots per worker for admin scheduling & process drag-highlight.
 * Mirrors legacy `getAvailableHours` in `libs/api/utils/src/lib/get-available-hours.ts`.
 */
export function computeAdminAvailableSlots(params: {
  dateStr: string;
  durationHours: number;
  treatmentIds: readonly string[];
  centers: readonly DesktopBookingCenter[];
  workers: readonly DesktopBookingWorker[];
  dayShifts: readonly DesktopBookingDayShift[];
  bookings: readonly AdminAvailabilityBooking[];
  treatments: readonly DesktopBookingTreatment[];
  equipments: readonly DesktopBookingEquipment[];
  processes: readonly DesktopBookingProcess[];
  useWorkerTreatmentDuration?: boolean;
}): AdminAvailableSlot[] {
  const useWorkerTreatmentDuration = params.useWorkerTreatmentDuration ?? false;
  const schedule = buildAvailabilityScheduleIndex(params);
  const results: AdminAvailableSlot[] = [];

  for (const worker of params.workers) {
    const eligible = resolveEligibleWorkerShift({
      worker,
      durationHours: params.durationHours,
      treatmentIds: params.treatmentIds,
      useWorkerTreatmentDuration,
      schedule,
    });
    if (!eligible) continue;

    results.push(
      ...collectWorkerAvailableSlots({
        eligible,
        dateStr: params.dateStr,
        schedule,
        processes: params.processes,
      }),
    );
  }

  return results;
}
