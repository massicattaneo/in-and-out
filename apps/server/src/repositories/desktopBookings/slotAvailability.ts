import {
  adminRangesOverlap,
  calendarDocSchema,
  closureDocSchema,
  workerDocSchema,
  type DesktopBookingDayShift,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { getMadridDateParts, getMadridDayRange, madridLocalToUtcMs } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { asIdString, parseCollectionDocs } from "./bookingNormalization.js";
import { resolveAdminDaySchedule } from "./daySchedule.js";

export interface SlotAvailabilityParams {
  workerId: string;
  start: number;
  end: number;
  excludeBookingId?: string;
}

export type SlotAvailabilityResult =
  { ok: true; worker: WorkerDoc; centerIndex: number } | { ok: false; reason: string };

function validateWorkerShiftWindow(params: {
  workerIndex: number;
  dayShifts: readonly DesktopBookingDayShift[];
  dateStr: string;
  start: number;
  end: number;
}): { ok: true; centerIndex: number } | { ok: false; reason: string } {
  const shift = params.dayShifts.find((item) => item.workerIndex === params.workerIndex);
  if (!shift || shift.to <= shift.from) {
    return { ok: false, reason: "La trabajadora no tiene turno disponible en ese horario" };
  }

  const shiftStartMs = madridLocalToUtcMs(params.dateStr, shift.from);
  const shiftEndMs = madridLocalToUtcMs(params.dateStr, shift.to);
  if (params.start < shiftStartMs || params.end > shiftEndMs) {
    return { ok: false, reason: "El horario está fuera del turno de la trabajadora" };
  }

  return { ok: true, centerIndex: shift.centerIndex };
}

function hasConflictingBooking(
  rawDayBookings: readonly unknown[],
  params: SlotAvailabilityParams,
): boolean {
  for (const raw of rawDayBookings) {
    const booking = raw as Record<string, unknown>;
    const bookingId = asIdString(booking._id);
    if (params.excludeBookingId && bookingId === params.excludeBookingId) continue;
    if (booking.processId === 96) continue;

    const existingStart = typeof booking.start === "number" ? booking.start : Number.NaN;
    const existingEnd = typeof booking.end === "number" ? booking.end : Number.NaN;
    if (!Number.isFinite(existingStart) || !Number.isFinite(existingEnd)) continue;

    if (adminRangesOverlap(params.start, params.end, existingStart, existingEnd)) {
      return true;
    }
  }
  return false;
}

export async function checkAdminSlotAvailability(
  db: Db,
  params: SlotAvailabilityParams,
): Promise<SlotAvailabilityResult> {
  const dateStr = getMadridDateParts(params.start).dateStr;
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const [centers, rawWorkers, rawCalendars, rawClosures, rawDayBookings] = await Promise.all([
    fetchActivePhysicalCenters(db),
    db
      .collection("workers")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("closures")
      .find({ from: { $lte: dayEndMs }, to: { $gte: dayStartMs } })
      .toArray(),
    db
      .collection("bookings")
      .find({
        workerId: params.workerId,
        start: { $lt: dayEndMs + 1 },
        end: { $gt: dayStartMs },
      })
      .toArray(),
  ]);

  const workers = parseCollectionDocs(rawWorkers, (doc) => workerDocSchema.parse(doc));
  const worker = workers.find((item) => item.id === params.workerId);
  if (!worker) {
    return { ok: false, reason: "Trabajadora no encontrada" };
  }

  const calendars = parseCollectionDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));
  const closures = parseCollectionDocs(rawClosures, (doc) => closureDocSchema.parse(doc));
  const { dayShifts } = resolveAdminDaySchedule(calendars, closures, centers, dateStr);

  const shiftCheck = validateWorkerShiftWindow({
    workerIndex: worker.index,
    dayShifts,
    dateStr,
    start: params.start,
    end: params.end,
  });
  if (!shiftCheck.ok) return shiftCheck;

  if (hasConflictingBooking(rawDayBookings, params)) {
    return { ok: false, reason: "Parece que ya hay una cita en esas horas" };
  }

  return { ok: true, worker, centerIndex: shiftCheck.centerIndex };
}
