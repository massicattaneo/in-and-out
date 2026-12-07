import {
  apiError,
  bookingAvailabilityResponseSchema,
  bookingDocSchema,
  calendarDocSchema,
  cancelBookingResponseSchema,
  centerDocSchema,
  closureDocSchema,
  createdBookingResponseSchema,
  equipmentDocSchema,
  processDocSchema,
  settingsDocSchema,
  treatmentDocSchema,
  workerDocSchema,
  type ApiError,
  type AuthSessionUser,
  type BookingAvailabilityResponse,
  type BookingCenterAvailability,
  type BookingDoc,
  type BookingSlot,
  type CalendarDoc,
  type CancelBookingInput,
  type CancelBookingResponse,
  type CenterDoc,
  type ClosureDoc,
  type CreateBookingInput,
  type CreatedBookingResponse,
  type EquipmentDoc,
  type ProcessDoc,
  type TreatmentDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { buildBookingConfirmationEmailMessage, type AuthMailer } from "../auth/mailer.js";

const MADRID_TIMEZONE = "Europe/Madrid";
const SLOT_STEP_MINUTES = 15;
const MIN_BOOKING_LEAD_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const madridPartsFormatter = new Intl.DateTimeFormat("en-US", {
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

export interface MadridDateParts {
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

/** Extracts calendar and wall-clock components in `Europe/Madrid` for a UTC epoch timestamp. */
export function getMadridDateParts(timestampMs: number): MadridDateParts {
  const parts = madridPartsFormatter.formatToParts(new Date(timestampMs));
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      lookup.set(part.type, part.value);
    }
  }

  const year = Number(lookup.get("year") ?? "1970");
  const month = Number(lookup.get("month") ?? "1");
  const day = Number(lookup.get("day") ?? "1");
  const rawHour = Number(lookup.get("hour") ?? "0");
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(lookup.get("minute") ?? "0");
  const seconds = Number(lookup.get("second") ?? "0");
  const weekdayStr = lookup.get("weekday") ?? "Sun";
  const dayOfWeek = WEEKDAY_MAP[weekdayStr] ?? 0;

  return {
    year,
    month,
    day,
    dayOfWeek,
    hours,
    minutes,
    seconds,
    dateStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    timeLabel: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

/** Converts a `YYYY-MM-DD` date and decimal hour in `Europe/Madrid` into a UTC epoch timestamp. */
export function madridLocalToUtcMs(dateStr: string, decimalHour: number): number {
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const wholeHours = Math.floor(decimalHour);
  const remainingMinutes = (decimalHour - wholeHours) * 60;
  const minutes = Math.floor(remainingMinutes);
  const seconds = Math.round((remainingMinutes - minutes) * 60);

  const utcGuess = Date.UTC(year, month - 1, day, wholeHours, minutes, seconds, 0);

  const computeOffset = (utcMs: number) => {
    const p = getMadridDateParts(utcMs);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hours, p.minutes, p.seconds, 0);
    return localAsUtc - utcMs;
  };

  const firstPass = utcGuess - computeOffset(utcGuess);
  const secondPass = utcGuess - computeOffset(firstPass);
  return secondPass;
}

/** Returns start (00:00:00) and end (23:59:59.999) UTC epoch bounds for a Madrid calendar date. */
export function getMadridDayRange(dateStr: string): { dayStartMs: number; dayEndMs: number } {
  const dayStartMs = madridLocalToUtcMs(dateStr, 0);
  const [y, m, d] = dateStr.split("-").map(Number);
  const nextDayUtc = new Date(Date.UTC(y!, m! - 1, d! + 1, 0, 0, 0));
  const nextDateStr = `${nextDayUtc.getUTCFullYear()}-${String(nextDayUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(nextDayUtc.getUTCDate()).padStart(2, "0")}`;
  const dayEndMs = madridLocalToUtcMs(nextDateStr, 0) - 1;
  return { dayStartMs, dayEndMs };
}

/** Checks whether two half-open intervals `[aStart, aEnd)` and `[bStart, bEnd)` overlap. */
export function dateRangeOverlaps(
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

function getStartOfMadridWeekMs(timestampMs: number): number {
  const parts = getMadridDateParts(timestampMs);
  const dayMidnightMs = madridLocalToUtcMs(parts.dateStr, 0);
  return dayMidnightMs - parts.dayOfWeek * DAY_MS;
}

interface DayShiftSlot {
  centerIndex: number;
  workerIndex: number;
  from: number;
  to: number;
}

/** Resolves worker shift slots for a specific Madrid date, applying week rotation and calendar exceptions. */
export function resolveDayCalendarSlots(
  calendars: readonly CalendarDoc[],
  dateStr: string,
): DayShiftSlot[] {
  if (calendars.length === 0) return [];
  const dayMidMs = madridLocalToUtcMs(dateStr, 12);

  const matching = calendars
    .filter((cal) => cal.from <= dayMidMs && cal.to >= dayMidMs)
    .sort((a, b) => b.from - a.from);
  const cal = matching[0] ?? [...calendars].sort((a, b) => b.from - a.from)[0];
  if (!cal || cal.weeks.length === 0) return [];

  const targetParts = getMadridDateParts(dayMidMs);
  const startWeekMs = getStartOfMadridWeekMs(cal.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weekDiff = Math.max(0, Math.round((targetWeekMs - startWeekMs) / WEEK_MS));
  const activeWeek = cal.weeks[weekDiff % cal.weeks.length];
  if (!activeWeek) return [];

  const regularSlots = activeWeek.days[targetParts.dayOfWeek] ?? [];
  const dayExceptions = cal.exceptions.filter((exc) => {
    const excParts = getMadridDateParts(exc.timestamp);
    return (
      excParts.year === targetParts.year &&
      excParts.month === targetParts.month &&
      excParts.day === targetParts.day
    );
  });

  if (dayExceptions.length === 0) {
    return regularSlots.map((slot) => ({
      centerIndex: slot.centerIndex,
      workerIndex: slot.workerIndex,
      from: slot.from,
      to: slot.to,
    }));
  }

  const overriddenWorkerIndexes = new Set(dayExceptions.map((exc) => exc.workerIndex));
  const filteredRegular = regularSlots
    .filter((slot) => !overriddenWorkerIndexes.has(slot.workerIndex))
    .map((slot) => ({
      centerIndex: slot.centerIndex,
      workerIndex: slot.workerIndex,
      from: slot.from,
      to: slot.to,
    }));

  const exceptionSlots = dayExceptions.map((exc) => ({
    centerIndex: exc.centerIndex,
    workerIndex: exc.workerIndex,
    from: exc.from,
    to: exc.to,
  }));

  return [...filteredRegular, ...exceptionSlots];
}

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

function resolveBookingTreatmentIds(
  booking: BookingDoc,
  treatmentsByProcessId: ReadonlyMap<number, readonly string[]>,
): readonly string[] {
  if (booking.treatments.length > 0) return booking.treatments;
  return treatmentsByProcessId.get(booking.processId) ?? [];
}

function anyTreatmentNeedsRoom(
  ids: readonly string[],
  treatmentById: ReadonlyMap<string, TreatmentDoc>,
): boolean {
  return ids.some((id) => treatmentById.get(id)?.needRoom === true);
}

function getTreatmentsEquipmentIds(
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

function getCenterInstallationForEquipments(
  equipmentIds: readonly string[],
  equipmentById: ReadonlyMap<string, EquipmentDoc>,
  centerId: string,
): { quantity: number; rooms: string[] } {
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

interface CandidateWorkerSlot {
  center: CenterDoc;
  worker: WorkerDoc;
  start: number;
  end: number;
  durationMinutes: number;
}

interface ComputedAvailabilityInternal {
  response: BookingAvailabilityResponse;
  requestedTreatments: TreatmentDoc[];
  candidates: CandidateWorkerSlot[];
}

function computeBookingAvailabilityInternal(
  input: ComputeBookingAvailabilityInput,
): ComputedAvailabilityInternal {
  const nowMs = input.nowMs ?? Date.now();
  const { dayStartMs, dayEndMs } = getMadridDayRange(input.date);

  const sortedCenters = [...input.centers]
    .filter((c) => !c.closed && c.physical)
    .sort((a, b) => a.index - b.index);

  if (!input.bookingOnlineEnabled) {
    return {
      response: bookingAvailabilityResponseSchema.parse({
        date: input.date,
        bookingOnlineEnabled: false,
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

  const treatmentById = new Map<string, TreatmentDoc>();
  for (const tr of input.treatments) {
    treatmentById.set(tr.id, tr);
  }

  const requestedTreatments: TreatmentDoc[] = [];
  for (const id of input.treatmentIds) {
    const tr = treatmentById.get(id);
    if (!tr || !tr.active || tr.deleted || !tr.canBookOnline) {
      return {
        response: bookingAvailabilityResponseSchema.parse({
          date: input.date,
          bookingOnlineEnabled: true,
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
    requestedTreatments.push(tr);
  }

  const averageDurationMinutes = requestedTreatments.reduce(
    (sum, tr) => sum + tr.averageDuration,
    0,
  );

  const daySlots = resolveDayCalendarSlots(input.calendars, input.date);
  const overlappingClosures = input.closures.filter((c) =>
    dateRangeOverlaps(dayStartMs, dayEndMs + 1, c.from, c.to + 1),
  );

  const closedCenterIndexes = new Set<number>();
  const closedWorkerIndexes = new Set<number>();
  for (const closure of overlappingClosures) {
    if (closure.type !== "holiday" && closure.type !== "exception") {
      if (closure.centerIndex !== undefined) {
        closedCenterIndexes.add(closure.centerIndex);
      } else if (closure.workerIndex === undefined) {
        for (const c of input.centers) {
          closedCenterIndexes.add(c.index);
        }
      }
    } else if (
      (closure.type === "holiday" && closure.status === "accepted") ||
      closure.type === "exception"
    ) {
      if (closure.workerIndex !== undefined) {
        closedWorkerIndexes.add(closure.workerIndex);
      }
    }
  }

  const activeWorkers = input.workers.filter((w) => !w.deleted && !w.isWaitingList);
  const workerByIndex = new Map<number, WorkerDoc>();
  const workerById = new Map<string, WorkerDoc>();
  for (const worker of activeWorkers) {
    workerByIndex.set(worker.index, worker);
    workerById.set(worker.id, worker);
  }

  const equipmentById = new Map<string, EquipmentDoc>();
  for (const eq of input.equipments) {
    if (!eq.deleted) {
      equipmentById.set(eq.id, eq);
    }
  }

  const treatmentsByProcessId = new Map<number, readonly string[]>();
  for (const proc of input.processes) {
    if (!proc.deleted) {
      treatmentsByProcessId.set(proc.processId, proc.treatments);
    }
  }

  const dayBookings = input.bookings.filter((b) =>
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

  const requestedNeedsRoom = anyTreatmentNeedsRoom(input.treatmentIds, treatmentById);
  const requestedEquipments = getTreatmentsEquipmentIds(input.treatmentIds, treatmentById);
  const requestedNeedsEquipment = requestedEquipments.length > 0;
  const requestedEquipmentSet = new Set(requestedEquipments);

  const minAllowedStartMs = nowMs + MIN_BOOKING_LEAD_MS;
  const candidates: CandidateWorkerSlot[] = [];

  const slotsMapByCenter = new Map<
    number,
    Map<number, { start: number; end: number; durationMinutes: number; count: number }>
  >();

  for (const center of sortedCenters) {
    slotsMapByCenter.set(center.index, new Map());
  }

  for (const shift of daySlots) {
    if (closedCenterIndexes.has(shift.centerIndex)) continue;
    if (closedWorkerIndexes.has(shift.workerIndex)) continue;

    const center = sortedCenters.find((c) => c.index === shift.centerIndex);
    const worker = workerByIndex.get(shift.workerIndex);
    if (!center || !worker) continue;

    const workerDurationById = new Map<string, number>();
    for (const cap of worker.treatments) {
      workerDurationById.set(cap.id, cap.duration);
    }

    let rawDurationMinutes = 0;
    let workerCapable = true;
    for (const trId of input.treatmentIds) {
      const dur = workerDurationById.get(trId);
      if (dur === undefined) {
        workerCapable = false;
        break;
      }
      rawDurationMinutes += dur;
    }
    if (!workerCapable || rawDurationMinutes <= 0) continue;

    const durationMinutes = Math.ceil(rawDurationMinutes / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
    const durationQuarters = durationMinutes / SLOT_STEP_MINUTES;

    const installation = requestedNeedsEquipment
      ? getCenterInstallationForEquipments(requestedEquipments, equipmentById, center.id)
      : null;

    if (requestedNeedsEquipment && (!installation || installation.quantity <= 0)) {
      continue;
    }

    const startQuarters = Math.ceil(shift.from * 4);
    const endQuarters = Math.floor(shift.to * 4);
    const workerBookings = bookingsByWorkerId.get(worker.id) ?? [];
    const centerBookings = bookingsByCenterIndex.get(center.index) ?? [];
    const centerSlotsMap = slotsMapByCenter.get(center.index)!;

    for (let q = startQuarters; q <= endQuarters - durationQuarters; q += 1) {
      const slotStartMs = madridLocalToUtcMs(input.date, q / 4);
      if (slotStartMs < minAllowedStartMs) continue;

      const slotEndMs = slotStartMs + durationMinutes * 60 * 1000;

      const workerBusy = workerBookings.some((b) =>
        dateRangeOverlaps(slotStartMs, slotEndMs, b.start, b.end),
      );
      if (workerBusy) continue;

      if (requestedNeedsRoom) {
        const totalRooms = center.rooms.length;
        if (totalRooms <= 0) continue;
        let occupiedRooms = 0;
        for (const b of centerBookings) {
          if (!dateRangeOverlaps(b.start, b.end, slotStartMs, slotEndMs)) continue;
          const bTreatments = resolveBookingTreatmentIds(b, treatmentsByProcessId);
          if (anyTreatmentNeedsRoom(bTreatments, treatmentById)) {
            occupiedRooms += 1;
          }
        }
        if (occupiedRooms >= totalRooms) continue;
      }

      if (requestedNeedsEquipment && installation) {
        let usedEquipments = 0;
        const remainingExclusiveRooms = [...installation.rooms];
        let equipmentBlocked = false;

        for (const b of centerBookings) {
          if (!dateRangeOverlaps(b.start, b.end, slotStartMs, slotEndMs)) continue;
          const bTreatments = resolveBookingTreatmentIds(b, treatmentsByProcessId);
          const bEquipments = getTreatmentsEquipmentIds(bTreatments, treatmentById);

          if (bEquipments.some((eqId) => requestedEquipmentSet.has(eqId))) {
            usedEquipments += 1;
            if (usedEquipments >= installation.quantity) {
              equipmentBlocked = true;
              break;
            }
          }

          if (bEquipments.length > 0 && remainingExclusiveRooms.length > 0) {
            const otherInstall = getCenterInstallationForEquipments(
              bEquipments,
              equipmentById,
              center.id,
            );
            if (otherInstall.rooms.length === 1) {
              const roomIdx = remainingExclusiveRooms.indexOf(otherInstall.rooms[0]!);
              if (roomIdx !== -1) {
                remainingExclusiveRooms.splice(roomIdx, 1);
                if (remainingExclusiveRooms.length === 0) {
                  equipmentBlocked = true;
                  break;
                }
              }
            }
          }
        }

        if (equipmentBlocked) continue;
      }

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
      } else {
        centerSlotsMap.set(slotStartMs, {
          start: slotStartMs,
          end: slotEndMs,
          durationMinutes,
          count: 1,
        });
      }
    }
  }

  const centerResults: BookingCenterAvailability[] = sortedCenters.map((center) => {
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
  return computeBookingAvailabilityInternal(input).response;
}

function parseDocs<T>(rawDocs: readonly unknown[], parse: (doc: unknown) => T): T[] {
  const result: T[] = [];
  for (const raw of rawDocs) {
    try {
      result.push(parse(raw));
    } catch {
      // Skip malformed legacy records safely
    }
  }
  return result;
}

async function loadSchedulingData(
  db: Db,
  dateStr: string,
  treatmentIds: readonly string[],
  nowMs: number,
): Promise<ComputeBookingAvailabilityInput> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const [
    rawSettings,
    rawCenters,
    rawTreatments,
    rawWorkers,
    rawEquipments,
    rawProcesses,
    rawCalendars,
    rawClosures,
    rawBookings,
  ] = await Promise.all([
    db.collection("settings").find({}).limit(1).next(),
    db.collection("centers").find({ closed: false, physical: true }).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ active: true, deleted: { $ne: true } })
      .toArray(),
    db
      .collection("workers")
      .find({ deleted: { $ne: true }, isWaitingList: { $ne: true } })
      .toArray(),
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("processes")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("closures")
      .find({ from: { $lte: dayEndMs }, to: { $gte: dayStartMs } })
      .toArray(),
    db
      .collection("bookings")
      .find({ start: { $lt: dayEndMs + 1 }, end: { $gt: dayStartMs } })
      .toArray(),
  ]);

  let bookingOnlineEnabled = true;
  if (rawSettings) {
    const parsedSettings = settingsDocSchema.safeParse(rawSettings);
    if (parsedSettings.success) {
      bookingOnlineEnabled = parsedSettings.data.bookingOnlineEnabled;
    } else if (
      typeof rawSettings === "object" &&
      "bookingOnlineEnabled" in rawSettings &&
      typeof rawSettings.bookingOnlineEnabled === "boolean"
    ) {
      bookingOnlineEnabled = rawSettings.bookingOnlineEnabled;
    }
  }

  return {
    date: dateStr,
    treatmentIds,
    nowMs,
    bookingOnlineEnabled,
    centers: parseDocs(rawCenters, (doc) => centerDocSchema.parse(doc)),
    treatments: parseDocs(rawTreatments, (doc) => treatmentDocSchema.parse(doc)),
    workers: parseDocs(rawWorkers, (doc) => workerDocSchema.parse(doc)),
    equipments: parseDocs(rawEquipments, (doc) => equipmentDocSchema.parse(doc)),
    processes: parseDocs(rawProcesses, (doc) => processDocSchema.parse(doc)),
    calendars: parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc)),
    closures: parseDocs(rawClosures, (doc) => closureDocSchema.parse(doc)),
    bookings: parseDocs(rawBookings, (doc) => bookingDocSchema.parse(doc)),
  };
}

/** Loads scheduling collections from MongoDB and computes live booking availability for a date & treatments. */
export async function fetchBookingAvailability(
  db: Db,
  dateStr: string,
  treatmentIds: readonly string[],
  nowMs = Date.now(),
): Promise<BookingAvailabilityResponse> {
  const data = await loadSchedulingData(db, dateStr, treatmentIds, nowMs);
  return computeBookingAvailability(data);
}

/** Validates live slot availability and persists a confirmed customer appointment into MongoDB. */
export function createCustomerBooking(
  db: Db,
  customer: AuthSessionUser,
  input: CreateBookingInput,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): ResultAsync<CreatedBookingResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();

  return ResultAsync.fromPromise(
    loadSchedulingData(db, input.date, input.treatmentIds, nowMs),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load scheduling data",
        service: "mongodb",
        originalError: error,
      }),
  ).andThen((scheduling) => {
    if (!scheduling.bookingOnlineEnabled) {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "Online booking is currently disabled",
          service: "booking",
        }),
      );
    }

    const center = scheduling.centers.find(
      (c) => c.id === input.centerId && !c.closed && c.physical,
    );
    if (!center) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Selected beauty center is unavailable",
          service: "booking",
        }),
      );
    }

    const computed = computeBookingAvailabilityInternal(scheduling);
    if (computed.requestedTreatments.length !== input.treatmentIds.length) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "One or more selected treatments cannot be booked online",
          service: "booking",
        }),
      );
    }

    const candidate = computed.candidates.find(
      (c) => c.center.id === center.id && c.start === input.start,
    );
    if (!candidate) {
      return errAsync(
        apiError({
          code: "CONFLICT",
          message: "Selected time slot is no longer available",
          service: "booking",
        }),
      );
    }

    const summary = computed.requestedTreatments.map((tr) => tr.title).join(", ");
    const durationHours = candidate.durationMinutes / 60;
    const clientIdValue = customer.legacyUserId ?? "";

    const bookingInsertDoc = {
      workerId: candidate.worker.id,
      summary,
      start: candidate.start,
      end: candidate.end,
      duration: durationHours,
      label: center.label,
      processId: 97,
      clientId: clientIdValue,
      treatments: [...input.treatmentIds],
      email: customer.email,
      blockedWith: "",
      reminderSent: "none",
      created: nowMs,
      source: "client" as const,
      worker: {
        _id: candidate.worker._id,
        id: candidate.worker.id,
        index: candidate.worker.index,
        label: candidate.worker.label,
        fullName: candidate.worker.fullName,
        photo: candidate.worker.photo,
        breakTimeDuration: candidate.worker.breakTimeDuration,
        isWaitingList: candidate.worker.isWaitingList,
        treatments: candidate.worker.treatments,
      },
    };

    return ResultAsync.fromPromise(
      (async () => {
        const insertRes = await db.collection("bookings").insertOne(bookingInsertDoc);
        const bookingId = String(insertRes.insertedId);

        await db
          .collection("bookings-logs")
          .insertOne({
            timestamp: nowMs,
            action: "insert",
            source: "client-web",
            event: {
              ...bookingInsertDoc,
              _id: bookingId,
              clientLabel: [customer.name, customer.surname].filter(Boolean).join(" ").trim(),
              center: {
                _id: center._id,
                id: center.id,
                index: center.index,
                label: center.label,
                color: center.color,
                address: center.address,
                phone: center.phone,
                mobile: center.mobile,
                closed: center.closed,
                physical: center.physical,
                billRef: center.billRef,
                bbvaRef: center.bbvaRef,
                rooms: center.rooms,
                google: center.google,
              },
            },
            session: buildBookingLogSession(customer),
          })
          .catch(() => {});

        if (customer.legacyUserId && ObjectId.isValid(customer.legacyUserId)) {
          await db
            .collection("users")
            .updateOne(
              { _id: new ObjectId(customer.legacyUserId) },
              { $set: { lastActionOnline: nowMs, lastBookOnline: nowMs } },
            )
            .catch(() => {});
        }

        const timeLabel = getMadridDateParts(candidate.start).timeLabel;
        const endTimeLabel = getMadridDateParts(candidate.end).timeLabel;

        if (options.mailer) {
          const emailPayload = buildBookingConfirmationEmailMessage({
            bookingId,
            email: customer.email,
            clientName: customer.name,
            summary,
            centerLabel: center.label,
            centerAddress: center.address,
            startMs: candidate.start,
            endMs: candidate.end,
            timeLabel,
            endTimeLabel,
            locale: customer.preferredLocale,
          });
          await options.mailer.sendEmail(emailPayload).catch(() => {});
        }

        return createdBookingResponseSchema.parse({
          id: bookingId,
          start: candidate.start,
          end: candidate.end,
          durationMinutes: candidate.durationMinutes,
          timeLabel,
          endTimeLabel,
          centerId: center.id,
          centerLabel: center.label,
          centerAddress: center.address,
          treatments: [...input.treatmentIds],
          summary,
          workerName: candidate.worker.label || null,
        });
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to persist appointment booking",
          service: "mongodb",
          originalError: error,
        }),
    );
  });
}

function buildBookingLogSession(customer: AuthSessionUser) {
  return {
    cookie: {
      httpOnly: true,
      originalMaxAge: 0,
      path: "/",
      secure: false,
    },
    userId: customer.id,
    email: customer.email,
  };
}

function buildBookingIdFilter(bookingId: string) {
  const cleanId = bookingId.trim();
  if (ObjectId.isValid(cleanId)) {
    return {
      $or: [{ _id: new ObjectId(cleanId) }, { _id: cleanId as unknown as ObjectId }],
    };
  }
  return { _id: cleanId as unknown as ObjectId };
}

function isBookingOwnedByCustomer(
  booking: Record<string, unknown>,
  customer: AuthSessionUser,
): boolean {
  const bookingEmail = typeof booking.email === "string" ? booking.email.trim().toLowerCase() : "";
  if (bookingEmail && bookingEmail === customer.email.trim().toLowerCase()) {
    return true;
  }
  const bookingClientId =
    booking.clientId !== undefined && booking.clientId !== null ? String(booking.clientId) : "";
  if (!bookingClientId) return false;
  return (
    bookingClientId === customer.id ||
    (Boolean(customer.legacyUserId) && bookingClientId === customer.legacyUserId)
  );
}

/**
 * Cancels an upcoming client-booked appointment and records an audit log entry.
 */
export function cancelCustomerBooking(
  db: Db,
  customer: AuthSessionUser,
  input: CancelBookingInput,
  options: { nowMs?: number } = {},
): ResultAsync<CancelBookingResponse, ApiError> {
  if (!customer.emailVerified) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Verify your email address before cancelling appointments",
        service: "booking",
      }),
    );
  }

  const nowMs = options.nowMs ?? Date.now();
  const idFilter = buildBookingIdFilter(input.bookingId);
  const bookingsCol = db.collection("bookings");

  return ResultAsync.fromPromise(bookingsCol.findOne(idFilter), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load appointment booking",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen((rawBooking) => {
    if (!rawBooking) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Appointment booking not found",
          service: "booking",
        }),
      );
    }

    const booking = rawBooking as Record<string, unknown>;
    if (!isBookingOwnedByCustomer(booking, customer)) {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "You do not have permission to cancel this appointment",
          service: "booking",
        }),
      );
    }

    if (booking.source === "admin") {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "Studio-created appointments cannot be cancelled online",
          service: "booking",
        }),
      );
    }

    if (typeof booking.start === "number" && booking.start <= nowMs) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Past or already started appointments cannot be cancelled",
          service: "booking",
        }),
      );
    }

    const motivation = input.motivation?.trim();

    return ResultAsync.fromPromise(
      (async () => {
        const deleteRes = await bookingsCol.deleteOne(idFilter);
        if (deleteRes.deletedCount === 0) {
          throw new Error("BOOKING_DELETE_MISSING");
        }

        await db
          .collection("bookings-logs")
          .insertOne({
            timestamp: nowMs,
            action: "delete",
            source: "client-web",
            event: booking,
            ...(motivation ? { motivation } : {}),
            session: buildBookingLogSession(customer),
          })
          .catch(() => {});

        return cancelBookingResponseSchema.parse({
          id: input.bookingId.trim(),
          cancelled: true,
        });
      })(),
      (error) =>
        error instanceof Error && error.message === "BOOKING_DELETE_MISSING"
          ? apiError({
              code: "NOT_FOUND",
              message: "Appointment booking not found",
              service: "booking",
            })
          : apiError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Failed to cancel appointment booking",
              service: "mongodb",
              originalError: error,
            }),
    );
  });
}
