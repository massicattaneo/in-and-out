import {
  apiError,
  calendarDocSchema,
  desktopBookingDayShiftSchema,
  type ApiError,
  type CalendarDoc,
  type ClosureDoc,
  type DesktopBookingDayShift,
  type DesktopBookingExceptionInput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  dateRangeOverlaps,
  getMadridDateParts,
  getMadridDayRange,
  madridLocalToUtcMs,
  type MadridDateParts,
} from "../booking.js";
import { buildMongoIdFilter } from "./bookingNormalization.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const ADMIN_DEFAULT_SHIFT_HOUR = 9.5;

interface DayClosureMaps {
  closedCenterTypes: Map<number, ClosureDoc["type"]>;
  closedWorkerTypes: Map<number, ClosureDoc["type"]>;
}

function getStartOfMadridWeekMs(timestampMs: number): number {
  const parts = getMadridDateParts(timestampMs);
  const dayMidnightMs = madridLocalToUtcMs(parts.dateStr, 0);
  return dayMidnightMs - parts.dayOfWeek * DAY_MS;
}

function selectActiveCalendar(
  calendars: readonly CalendarDoc[],
  dayMidMs: number,
): CalendarDoc | null {
  const matching = calendars
    .filter((cal) => cal.from <= dayMidMs && cal.to >= dayMidMs)
    .sort((a, b) => b.from - a.from);
  return matching[0] ?? [...calendars].sort((a, b) => b.from - a.from)[0] ?? null;
}

function filterDayExceptions(
  exceptions: CalendarDoc["exceptions"],
  targetParts: MadridDateParts,
): CalendarDoc["exceptions"] {
  return exceptions.filter((exc) => {
    const excParts = getMadridDateParts(exc.timestamp);
    return (
      excParts.year === targetParts.year &&
      excParts.month === targetParts.month &&
      excParts.day === targetParts.day
    );
  });
}

function mergeRegularAndExceptionSlots(
  regularSlots: ReadonlyArray<{
    centerIndex: number;
    workerIndex: number;
    from: number;
    to: number;
  }>,
  dayExceptions: CalendarDoc["exceptions"],
): DesktopBookingDayShift[] {
  const overriddenWorkers = new Set(dayExceptions.map((exc) => exc.workerIndex));
  return [
    ...regularSlots
      .filter((slot) => !overriddenWorkers.has(slot.workerIndex))
      .map((slot) => ({
        centerIndex: slot.centerIndex,
        workerIndex: slot.workerIndex,
        from: slot.from,
        to: slot.to,
        hasException: false,
        closureType: null,
      })),
    ...dayExceptions.map((exc) => ({
      centerIndex: exc.centerIndex,
      workerIndex: exc.workerIndex,
      from: exc.from,
      to: exc.to,
      hasException: true,
      closureType: null,
    })),
  ];
}

function recordClosureEffect(
  closure: ClosureDoc,
  centers: readonly { index: number }[],
  maps: DayClosureMaps,
): void {
  const isWorkerClosureType = closure.type === "holiday" || closure.type === "exception";
  if (isWorkerClosureType) {
    const isEffectiveWorkerClosure = closure.type === "exception" || closure.status === "accepted";
    if (isEffectiveWorkerClosure && closure.workerIndex !== undefined) {
      maps.closedWorkerTypes.set(closure.workerIndex, closure.type);
    }
    return;
  }

  if (closure.centerIndex !== undefined) {
    maps.closedCenterTypes.set(closure.centerIndex, closure.type);
    return;
  }
  if (closure.workerIndex !== undefined) return;

  for (const center of centers) {
    maps.closedCenterTypes.set(center.index, closure.type);
  }
}

function collectDayClosures(
  closures: readonly ClosureDoc[],
  centers: readonly { index: number }[],
  dayStartMs: number,
  dayEndMs: number,
): DayClosureMaps {
  const maps: DayClosureMaps = {
    closedCenterTypes: new Map(),
    closedWorkerTypes: new Map(),
  };

  for (const closure of closures) {
    if (!dateRangeOverlaps(dayStartMs, dayEndMs + 1, closure.from, closure.to + 1)) continue;
    recordClosureEffect(closure, centers, maps);
  }

  return maps;
}

function applyClosureToShift(
  slot: DesktopBookingDayShift,
  maps: DayClosureMaps,
): DesktopBookingDayShift {
  const closureType =
    maps.closedWorkerTypes.get(slot.workerIndex) ??
    maps.closedCenterTypes.get(slot.centerIndex) ??
    null;

  if (!closureType) {
    return desktopBookingDayShiftSchema.parse(slot);
  }

  return desktopBookingDayShiftSchema.parse({
    ...slot,
    from: ADMIN_DEFAULT_SHIFT_HOUR,
    to: ADMIN_DEFAULT_SHIFT_HOUR,
    closureType,
  });
}

export function resolveAdminDaySchedule(
  calendars: readonly CalendarDoc[],
  closures: readonly ClosureDoc[],
  centers: readonly { index: number }[],
  dateStr: string,
): { calendarId: string | null; dayShifts: DesktopBookingDayShift[] } {
  if (calendars.length === 0) {
    return { calendarId: null, dayShifts: [] };
  }

  const dayMidMs = madridLocalToUtcMs(dateStr, 12);
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const activeCalendar = selectActiveCalendar(calendars, dayMidMs);
  if (!activeCalendar || activeCalendar.weeks.length === 0) {
    return { calendarId: activeCalendar?._id ?? null, dayShifts: [] };
  }

  const targetParts = getMadridDateParts(dayMidMs);
  const startWeekMs = getStartOfMadridWeekMs(activeCalendar.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weekDiff = Math.max(0, Math.round((targetWeekMs - startWeekMs) / WEEK_MS));
  const activeWeek = activeCalendar.weeks[weekDiff % activeCalendar.weeks.length];
  if (!activeWeek) {
    return { calendarId: activeCalendar._id, dayShifts: [] };
  }

  const regularSlots = activeWeek.days[targetParts.dayOfWeek] ?? [];
  const dayExceptions = filterDayExceptions(activeCalendar.exceptions, targetParts);
  const mergedSlots = mergeRegularAndExceptionSlots(regularSlots, dayExceptions);
  const closureMaps = collectDayClosures(closures, centers, dayStartMs, dayEndMs);
  const dayShifts = mergedSlots.map((slot) => applyClosureToShift(slot, closureMaps));

  return { calendarId: activeCalendar._id, dayShifts };
}

/** Upserts a single-day schedule exception for a worker on the active calendar. */
export function upsertDesktopCalendarException(
  db: Db,
  input: DesktopBookingExceptionInput,
): ResultAsync<{ ok: true }, ApiError> {
  if (input.to < input.from) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La hora de fin debe ser mayor o igual que la hora de inicio",
        service: "desktop-bookings",
      }),
    );
  }

  return fromMongoPromise(
    db.collection("calendars").findOne(buildMongoIdFilter(input.calendarId)),
    "Failed to load calendar",
  ).andThen((rawCal) => {
    if (!rawCal) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Calendario no encontrado",
          service: "desktop-bookings",
        }),
      );
    }

    const cal = calendarDocSchema.parse(rawCal);
    const filteredExceptions = cal.exceptions.filter((exc) => {
      if (exc.workerIndex !== input.workerIndex) return true;
      return getMadridDateParts(exc.timestamp).dateStr !== input.date;
    });

    const nextExceptions = [
      ...filteredExceptions,
      {
        timestamp: madridLocalToUtcMs(input.date, 12),
        workerIndex: input.workerIndex,
        centerIndex: input.centerIndex,
        from: input.from,
        to: input.to,
      },
    ];

    return fromMongoPromise(
      db
        .collection("calendars")
        .updateOne(buildMongoIdFilter(input.calendarId), { $set: { exceptions: nextExceptions } })
        .then(() => ({ ok: true as const })),
      "Failed to save schedule exception",
    );
  });
}
