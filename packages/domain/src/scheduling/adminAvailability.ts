import type {
  DesktopBookingCenter,
  DesktopBookingDayShift,
  DesktopBookingEquipment,
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingTreatment,
  DesktopBookingWorker,
} from "../schemas/desktopBookings.js";

export const ADMIN_HOUR_TIME_SLOTS = 4;
export const ADMIN_STARTING_HOUR = 9.5;
export const ADMIN_ENDING_HOUR = 20;
export const ADMIN_TIME_SLOTS = (ADMIN_ENDING_HOUR - ADMIN_STARTING_HOUR) * ADMIN_HOUR_TIME_SLOTS;

const MADRID_TIMEZONE = "Europe/Madrid";

const madridFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: MADRID_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface AdminMadridParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hours: number;
  minutes: number;
  seconds: number;
  dateStr: string;
  timeLabel: string;
}

/** Extracts Europe/Madrid date and time parts from an epoch timestamp (browser & node safe). */
export function getAdminMadridParts(timestampMs: number): AdminMadridParts {
  const parts = madridFormatter.formatToParts(new Date(timestampMs));
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") lookup.set(part.type, part.value);
  }
  const year = Number(lookup.get("year") ?? "1970");
  const month = Number(lookup.get("month") ?? "1");
  const day = Number(lookup.get("day") ?? "1");
  const rawHour = Number(lookup.get("hour") ?? "0");
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(lookup.get("minute") ?? "0");
  const seconds = Number(lookup.get("second") ?? "0");
  const weekday = lookup.get("weekday") ?? "Sun";

  return {
    year,
    month,
    day,
    dayOfWeek: WEEKDAY_MAP[weekday] ?? 0,
    hours,
    minutes,
    seconds,
    dateStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    timeLabel: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

/** Converts a `YYYY-MM-DD` date and decimal Madrid hour (e.g. `9.5` -> `09:30`) to UTC epoch ms. */
export function adminMadridHourToUtcMs(dateStr: string, decimalHour: number): number {
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  const totalMinutes = Math.round(decimalHour * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes - wholeHours * 60;

  const utcGuess = Date.UTC(year, month - 1, day, wholeHours, minutes, 0, 0);
  const computeOffset = (utcMs: number) => {
    const p = getAdminMadridParts(utcMs);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds, 0);
    return localAsUtc - utcMs;
  };
  const firstPass = utcGuess - computeOffset(utcGuess);
  return utcGuess - computeOffset(firstPass);
}

/** Converts an epoch timestamp to Madrid decimal hours (e.g. `10:30` -> `10.5`). */
export function adminUtcMsToMadridDecimalHour(timestampMs: number): number {
  const parts = getAdminMadridParts(timestampMs);
  return parts.hours + parts.minutes / 60;
}

/** Formats a decimal hour (e.g. `9.5`) into `HH:MM`. */
export function formatAdminDecimalHour(decimalHour: number): string {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes - hours * 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Checks half-open overlap `[aStart, aEnd)` vs `[bStart, bEnd)`. */
export function adminRangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  if (aStart <= bStart && bStart < aEnd) return true;
  if (aStart < bEnd && bEnd <= aEnd) return true;
  if (bStart < aStart && aEnd < bEnd) return true;
  return false;
}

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

function resolveBookingTreatments(
  booking: Pick<DesktopBookingEvent, "treatments" | "processId">,
  processes: readonly Pick<DesktopBookingProcess, "processId" | "treatments">[],
): readonly string[] {
  if (booking.treatments.length > 0) return booking.treatments;
  return processes.find((p) => p.processId === booking.processId)?.treatments ?? [];
}

function getTreatmentsEquipments(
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

function getCenterEqInstallation(
  equipmentIds: readonly string[],
  equipmentById: ReadonlyMap<string, DesktopBookingEquipment>,
  centerId: string,
): { quantity: number; rooms: string[] } {
  for (const eqId of equipmentIds) {
    const eq = equipmentById.get(eqId);
    if (!eq) continue;
    const inst = eq.installations.find((i) => i.centerId === centerId);
    if (inst) return { quantity: inst.quantity, rooms: [...inst.rooms] };
  }
  return { quantity: 0, rooms: [] };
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
  bookings: readonly Pick<
    DesktopBookingEvent,
    "id" | "workerId" | "start" | "end" | "processId" | "treatments"
  >[];
  treatments: readonly DesktopBookingTreatment[];
  equipments: readonly DesktopBookingEquipment[];
  processes: readonly DesktopBookingProcess[];
  useWorkerTreatmentDuration?: boolean;
}): AdminAvailableSlot[] {
  const {
    dateStr,
    durationHours,
    treatmentIds,
    centers,
    workers,
    dayShifts,
    bookings,
    treatments,
    equipments,
    processes,
    useWorkerTreatmentDuration = false,
  } = params;

  const treatmentById = new Map(treatments.map((t) => [t.id, t]));
  const equipmentById = new Map(equipments.map((e) => [e.id, e]));
  const centerByIndex = new Map(centers.map((c) => [c.index, c]));

  const activeBookings = bookings.filter((b) => b.processId !== 96);

  const workerShiftMap = new Map<number, DesktopBookingDayShift>();
  for (const shift of dayShifts) {
    if (!workerShiftMap.has(shift.workerIndex)) {
      workerShiftMap.set(shift.workerIndex, shift);
    }
  }

  const centerBookingsByCenterIdx = new Map<number, typeof activeBookings>();
  const workerById = new Map(workers.map((w) => [w.id, w]));
  for (const b of activeBookings) {
    const w = workerById.get(b.workerId);
    const shift = w ? workerShiftMap.get(w.index) : undefined;
    if (!shift) continue;
    const list = centerBookingsByCenterIdx.get(shift.centerIndex) ?? [];
    list.push(b);
    centerBookingsByCenterIdx.set(shift.centerIndex, list);
  }

  const reqNeedsRoom = treatmentIds.some((id) => treatmentById.get(id)?.needRoom === true);
  const reqEquipments = getTreatmentsEquipments(treatmentIds, treatmentById);
  const reqNeedsEq = reqEquipments.length > 0;
  const reqEqSet = new Set(reqEquipments);

  const results: AdminAvailableSlot[] = [];

  for (const worker of workers) {
    const shift = workerShiftMap.get(worker.index);
    if (!shift || shift.to <= shift.from) continue;

    const center = centerByIndex.get(shift.centerIndex);
    if (!center) continue;

    let effDuration = durationHours;
    if (useWorkerTreatmentDuration && treatmentIds.length > 0) {
      let mins = 0;
      let capable = true;
      for (const trId of treatmentIds) {
        const cap = worker.treatments.find((t) => t.id === trId);
        if (!cap) {
          capable = false;
          break;
        }
        mins += cap.duration;
      }
      if (!capable || mins <= 0) continue;
      effDuration = Math.ceil(mins / 15) * 0.25;
    }

    if (effDuration <= 0) continue;

    const installation = reqNeedsEq
      ? getCenterEqInstallation(reqEquipments, equipmentById, center.id)
      : null;
    if (reqNeedsEq && (!installation || installation.quantity <= 0)) {
      continue;
    }

    const workerBookings = activeBookings.filter((b) => b.workerId === worker.id);
    const centerBookings = centerBookingsByCenterIdx.get(center.index) ?? [];

    const eps = 1e-6;
    for (let h = shift.from; h <= shift.to - effDuration + eps; h += 0.25) {
      const slotStartMs = adminMadridHourToUtcMs(dateStr, h);
      const slotEndMs = slotStartMs + Math.round(effDuration * 60 * 60 * 1000);

      const busy = workerBookings.some((b) =>
        adminRangesOverlap(slotStartMs, slotEndMs, b.start, b.end),
      );
      if (busy) continue;

      if (reqNeedsRoom) {
        let remainingRooms = center.rooms.length;
        let blocked = remainingRooms <= 0;
        if (!blocked) {
          for (const b of centerBookings) {
            if (!adminRangesOverlap(b.start, b.end, slotStartMs, slotEndMs)) continue;
            const bTrts = resolveBookingTreatments(b, processes);
            if (bTrts.some((id) => treatmentById.get(id)?.needRoom === true)) {
              remainingRooms -= 1;
              if (remainingRooms <= 0) {
                blocked = true;
                break;
              }
            }
          }
        }
        if (blocked) continue;
      }

      if (reqNeedsEq && installation) {
        let usedEq = 0;
        const remainingRooms = [...installation.rooms];
        let blocked = false;

        for (const b of centerBookings) {
          if (!adminRangesOverlap(b.start, b.end, slotStartMs, slotEndMs)) continue;
          const bTrts = resolveBookingTreatments(b, processes);
          const bEqs = getTreatmentsEquipments(bTrts, treatmentById);

          if (bEqs.some((eqId) => reqEqSet.has(eqId))) {
            usedEq += 1;
            if (usedEq >= installation.quantity) {
              blocked = true;
              break;
            }
          }

          if (bEqs.length > 0 && remainingRooms.length > 0) {
            const otherInstall = getCenterEqInstallation(bEqs, equipmentById, center.id);
            if (otherInstall.rooms.length === 1) {
              const idx = remainingRooms.indexOf(otherInstall.rooms[0]!);
              if (idx !== -1) {
                remainingRooms.splice(idx, 1);
                if (remainingRooms.length === 0) {
                  blocked = true;
                  break;
                }
              }
            }
          }
        }
        if (blocked) continue;
      }

      results.push({
        workerIndex: worker.index,
        centerIndex: center.index,
        startMs: slotStartMs,
        endMs: slotEndMs,
        durationHours: effDuration,
      });
    }
  }

  return results;
}
