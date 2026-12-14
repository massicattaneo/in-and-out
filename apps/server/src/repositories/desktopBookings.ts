import {
  adminRangesOverlap,
  apiError,
  calendarDocSchema,
  closureDocSchema,
  desktopBookingBonusCardSchema,
  desktopBookingCenterSchema,
  desktopBookingDayShiftSchema,
  desktopBookingDeleteResponseSchema,
  desktopBookingEquipmentSchema,
  desktopBookingEventSchema,
  desktopBookingProcessSchema,
  desktopBookingPromotionSchema,
  desktopBookingsDayResponseSchema,
  desktopBookingsDayRevisionResponseSchema,
  desktopBookingTreatmentSchema,
  desktopBookingWorkerSchema,
  equipmentDocSchema,
  legacyCenterIdSchema,
  processDocSchema,
  promotionDocSchema,
  resolveAdminEventProcessId,
  workerDocSchema,
  type ApiError,
  type CalendarDoc,
  type ClosureDoc,
  type DesktopBookingByIdInput,
  type DesktopBookingCreateInput,
  type DesktopBookingDayShift,
  type DesktopBookingDeleteInput,
  type DesktopBookingDeleteResponse,
  type DesktopBookingEvent,
  type DesktopBookingExceptionInput,
  type DesktopBookingsDayResponse,
  type DesktopBookingsDayRevisionResponse,
  type DesktopBookingTreatment,
  type DesktopBookingUpdateInput,
  type DesktopUser,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { buildBookingConfirmationEmailMessage, type AuthMailer } from "../auth/mailer.js";
import { fromMongoPromise } from "../trpc/helpers.js";
import {
  dateRangeOverlaps,
  getMadridDateParts,
  getMadridDayRange,
  madridLocalToUtcMs,
} from "./booking.js";
import { fetchActivePhysicalCenters } from "./centers.js";
import { resolveDesktopAllowedCenters } from "./desktopAuth.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const ADMIN_DEFAULT_SHIFT_HOUR = 9.5;

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function parseDocs<T>(rawDocs: readonly unknown[], parse: (doc: unknown) => T): T[] {
  const out: T[] = [];
  for (const raw of rawDocs) {
    try {
      out.push(parse(raw));
    } catch {
      // Skip malformed legacy docs
    }
  }
  return out;
}

function getStartOfMadridWeekMs(timestampMs: number): number {
  const parts = getMadridDateParts(timestampMs);
  const dayMidnightMs = madridLocalToUtcMs(parts.dateStr, 0);
  return dayMidnightMs - parts.dayOfWeek * DAY_MS;
}

function resolveAdminDaySchedule(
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

  const matching = calendars
    .filter((cal) => cal.from <= dayMidMs && cal.to >= dayMidMs)
    .sort((a, b) => b.from - a.from);
  const cal = matching[0] ?? [...calendars].sort((a, b) => b.from - a.from)[0];
  if (!cal || cal.weeks.length === 0) {
    return { calendarId: cal?._id ?? null, dayShifts: [] };
  }

  const targetParts = getMadridDateParts(dayMidMs);
  const startWeekMs = getStartOfMadridWeekMs(cal.from);
  const targetWeekMs = getStartOfMadridWeekMs(dayMidMs);
  const weekDiff = Math.max(0, Math.round((targetWeekMs - startWeekMs) / WEEK_MS));
  const activeWeek = cal.weeks[weekDiff % cal.weeks.length];
  if (!activeWeek) {
    return { calendarId: cal._id, dayShifts: [] };
  }

  const regularSlots = activeWeek.days[targetParts.dayOfWeek] ?? [];
  const dayExceptions = cal.exceptions.filter((exc) => {
    const excParts = getMadridDateParts(exc.timestamp);
    return (
      excParts.year === targetParts.year &&
      excParts.month === targetParts.month &&
      excParts.day === targetParts.day
    );
  });

  const overriddenWorkers = new Set(dayExceptions.map((exc) => exc.workerIndex));
  const mergedSlots: DesktopBookingDayShift[] = [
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

  const overlappingClosures = closures.filter((c) =>
    dateRangeOverlaps(dayStartMs, dayEndMs + 1, c.from, c.to + 1),
  );

  const closedCenterTypes = new Map<number, ClosureDoc["type"]>();
  const closedWorkerTypes = new Map<number, ClosureDoc["type"]>();

  for (const closure of overlappingClosures) {
    if (closure.type !== "holiday" && closure.type !== "exception") {
      if (closure.centerIndex !== undefined) {
        closedCenterTypes.set(closure.centerIndex, closure.type);
      } else if (closure.workerIndex === undefined) {
        for (const c of centers) {
          closedCenterTypes.set(c.index, closure.type);
        }
      }
    } else if (
      (closure.type === "holiday" && closure.status === "accepted") ||
      closure.type === "exception"
    ) {
      if (closure.workerIndex !== undefined) {
        closedWorkerTypes.set(closure.workerIndex, closure.type);
      }
    }
  }

  const dayShifts = mergedSlots.map((slot) => {
    const workerClosure = closedWorkerTypes.get(slot.workerIndex);
    if (workerClosure) {
      return desktopBookingDayShiftSchema.parse({
        ...slot,
        from: ADMIN_DEFAULT_SHIFT_HOUR,
        to: ADMIN_DEFAULT_SHIFT_HOUR,
        closureType: workerClosure,
      });
    }
    const centerClosure = closedCenterTypes.get(slot.centerIndex);
    if (centerClosure) {
      return desktopBookingDayShiftSchema.parse({
        ...slot,
        from: ADMIN_DEFAULT_SHIFT_HOUR,
        to: ADMIN_DEFAULT_SHIFT_HOUR,
        closureType: centerClosure,
      });
    }
    return desktopBookingDayShiftSchema.parse(slot);
  });

  return { calendarId: cal._id, dayShifts };
}

interface MatchedClientRow {
  id: string;
  name: string;
  surname: string;
  tel: string;
  email: string;
}

async function fetchClientsLookupForBookings(
  db: Db,
  rawBookings: readonly Record<string, unknown>[],
): Promise<{
  byId: Map<string, MatchedClientRow>;
  byEmail: Map<string, MatchedClientRow>;
}> {
  const objectIds: ObjectId[] = [];
  const stringIds = new Set<string>();
  const emails = new Set<string>();

  for (const raw of rawBookings) {
    const cid = asIdString(raw.clientId).trim();
    if (cid) {
      stringIds.add(cid);
      if (ObjectId.isValid(cid)) objectIds.push(new ObjectId(cid));
    }
    const email = asCleanString(raw.email).toLowerCase();
    if (email) emails.add(email);
  }

  const orFilters: Array<Record<string, unknown>> = [];
  if (objectIds.length > 0) orFilters.push({ _id: { $in: objectIds } });
  if (stringIds.size > 0) orFilters.push({ _id: { $in: Array.from(stringIds) } });
  if (emails.size > 0) orFilters.push({ email: { $in: Array.from(emails) } });

  const byId = new Map<string, MatchedClientRow>();
  const byEmail = new Map<string, MatchedClientRow>();
  if (orFilters.length === 0) return { byId, byEmail };

  const rows = await db
    .collection("users")
    .find(
      { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
      { projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1 } },
    )
    .toArray();

  for (const raw of rows) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    if (!id) continue;
    const item: MatchedClientRow = {
      id,
      name: asCleanString(row.name),
      surname: asCleanString(row.surname),
      tel: asCleanString(row.tel),
      email: asCleanString(row.email).toLowerCase(),
    };
    byId.set(id, item);
    if (item.email) byEmail.set(item.email, item);
  }

  return { byId, byEmail };
}

function normalizeBookingEvent(
  raw: Record<string, unknown>,
  clientLookups: { byId: Map<string, MatchedClientRow>; byEmail: Map<string, MatchedClientRow> },
  treatments: readonly DesktopBookingTreatment[],
  processes: readonly { processId: number; treatments: string[] }[],
): DesktopBookingEvent | null {
  const id = asIdString(raw._id);
  const start =
    typeof raw.start === "number" && Number.isFinite(raw.start) ? raw.start : Number.NaN;
  const end = typeof raw.end === "number" && Number.isFinite(raw.end) ? raw.end : Number.NaN;
  if (!id || !Number.isFinite(start) || !Number.isFinite(end)) return null;

  const rawProcessId = typeof raw.processId === "number" ? raw.processId : 98;
  const treatmentIds = Array.isArray(raw.treatments)
    ? raw.treatments.filter((t): t is string => typeof t === "string")
    : [];
  const clientIdStr = asIdString(raw.clientId).trim();
  const emailStr = asCleanString(raw.email).toLowerCase();
  const matchedClient =
    (clientIdStr ? clientLookups.byId.get(clientIdStr) : undefined) ??
    (emailStr ? clientLookups.byEmail.get(emailStr) : undefined);

  const rawDuration =
    typeof raw.duration === "number" && Number.isFinite(raw.duration) && raw.duration > 0
      ? raw.duration
      : Math.max(0.25, (end - start) / (60 * 60 * 1000));

  const blockedWith =
    typeof raw.blockedWith === "string"
      ? raw.blockedWith
      : typeof raw.blockedWith === "number" && raw.blockedWith > 0
        ? String(raw.blockedWith)
        : "";

  return desktopBookingEventSchema.parse({
    id,
    workerId: asCleanString(raw.workerId),
    summary: typeof raw.summary === "string" ? raw.summary : "",
    start,
    end,
    duration: rawDuration,
    label: typeof raw.label === "string" ? raw.label : "",
    processId: rawProcessId,
    resolvedProcessId: resolveAdminEventProcessId(
      treatmentIds,
      rawProcessId,
      treatments,
      processes,
    ),
    clientId: matchedClient?.id ?? clientIdStr,
    clientName: matchedClient?.name ?? "",
    clientSurname: matchedClient?.surname ?? "",
    clientTel: matchedClient?.tel ?? "",
    clientEmail: matchedClient?.email ?? emailStr,
    treatments: treatmentIds,
    email: emailStr,
    blockedWith,
    reminderSent: typeof raw.reminderSent === "string" ? raw.reminderSent : "none",
    created: typeof raw.created === "number" ? raw.created : 0,
    source: raw.source === "admin" ? "admin" : "client",
  });
}

function buildBookingLogSession(desktopUser: DesktopUser) {
  return {
    cookie: {
      httpOnly: true,
      originalMaxAge: 0,
      path: "/",
      secure: false,
    },
    userId: desktopUser.id,
    adminLevel: desktopUser.adminLevel,
    isAdmin: true,
  };
}

function mapRawTreatments(rawDocs: readonly unknown[]): DesktopBookingTreatment[] {
  const result: DesktopBookingTreatment[] = [];
  for (const raw of rawDocs) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || !r.id) continue;
    result.push(
      desktopBookingTreatmentSchema.parse({
        id: r.id,
        title: typeof r.title === "string" ? r.title : r.id,
        type: typeof r.type === "string" ? r.type : "",
        price: typeof r.price === "number" && Number.isFinite(r.price) ? r.price : 0,
        averageDuration:
          typeof r.averageDuration === "number" && Number.isFinite(r.averageDuration)
            ? r.averageDuration
            : 30,
        needRoom: Boolean(r.needRoom),
        equipments: Array.isArray(r.equipments)
          ? r.equipments.filter((e): e is string => typeof e === "string")
          : [],
      }),
    );
  }
  return result;
}

/** Fetches calendar shifts, catalog metadata, and all bookings for a Madrid date (`YYYY-MM-DD`). */
export async function fetchDesktopBookingsDay(
  db: Db,
  desktopUser: DesktopUser,
  dateStr: string,
): Promise<DesktopBookingsDayResponse> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const [
    centers,
    rawWorkers,
    rawProcesses,
    rawTreatments,
    rawEquipments,
    rawPromotions,
    rawBonusCards,
    rawCalendars,
    rawClosures,
    rawBookings,
  ] = await Promise.all([
    fetchActivePhysicalCenters(db),
    db
      .collection("workers")
      .find({ deleted: { $ne: true } })
      .sort({ index: 1 })
      .toArray(),
    db
      .collection("processes")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("equipments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("promotions")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("bonusCards")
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

  const workers = parseDocs(rawWorkers, (doc) => workerDocSchema.parse(doc));
  const processes = parseDocs(rawProcesses, (doc) => processDocSchema.parse(doc));
  const treatments = mapRawTreatments(rawTreatments);
  const equipments = parseDocs(rawEquipments, (doc) => equipmentDocSchema.parse(doc));
  const promotions = parseDocs(rawPromotions, (doc) => promotionDocSchema.parse(doc));
  const calendars = parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));
  const closures = parseDocs(rawClosures, (doc) => closureDocSchema.parse(doc));

  const bonusCards = rawBonusCards
    .map((raw) => {
      const r = raw as Record<string, unknown>;
      if (typeof r.id !== "string" || !r.id) return null;
      const trts = Array.isArray(r.treatments)
        ? r.treatments
            .map((t) => {
              if (!t || typeof t !== "object") return null;
              const entry = t as Record<string, unknown>;
              if (typeof entry.id !== "string" || typeof entry.quantity !== "number") return null;
              return { id: entry.id, quantity: entry.quantity };
            })
            .filter((x): x is { id: string; quantity: number } => x !== null)
        : [];
      return desktopBookingBonusCardSchema.parse({
        id: r.id,
        title: typeof r.title === "string" ? r.title : r.id,
        price: typeof r.price === "number" ? r.price : 0,
        from: typeof r.from === "number" ? r.from : 0,
        to: typeof r.to === "number" ? r.to : Date.now() + 86_400_000,
        credit: typeof r.credit === "number" ? r.credit : 0,
        treatments: trts,
      });
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  let restrictedWorkerId: string | null = null;
  if (desktopUser.kind === "worker") {
    const workerEmail = desktopUser.otp[0]?.trim().toLowerCase() ?? "";
    const matchedWorker =
      workers.find((w) => w._id === desktopUser.id || w.id === desktopUser.id) ??
      (workerEmail
        ? workers.find((w) => w.email?.trim().toLowerCase() === workerEmail)
        : undefined);
    restrictedWorkerId = matchedWorker?.id ?? desktopUser.id;
  }

  const scopedBookings = restrictedWorkerId
    ? rawBookings.filter(
        (b) => asCleanString((b as Record<string, unknown>).workerId) === restrictedWorkerId,
      )
    : rawBookings;

  const clientLookups = await fetchClientsLookupForBookings(
    db,
    scopedBookings as Record<string, unknown>[],
  );

  const normalizedProcesses = processes.map((p) =>
    desktopBookingProcessSchema.parse({
      processId: p.processId,
      summary: p.summary,
      duration: p.duration,
      treatments: p.treatments,
    }),
  );

  const bookings: DesktopBookingEvent[] = [];
  for (const raw of scopedBookings) {
    const normalized = normalizeBookingEvent(
      raw as Record<string, unknown>,
      clientLookups,
      treatments,
      normalizedProcesses,
    );
    if (normalized) bookings.push(normalized);
  }

  const { calendarId, dayShifts } = resolveAdminDaySchedule(calendars, closures, centers, dateStr);

  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);
  const editablePhysicalCenters =
    allowedCenters.length === 0 ? centers : centers.filter((c) => allowedCenters.includes(c.id));

  return desktopBookingsDayResponseSchema.parse({
    date: dateStr,
    centers: centers.map((c) =>
      desktopBookingCenterSchema.parse({
        id: c.id,
        index: c.index,
        label: c.label,
        color: c.color,
        rooms: c.rooms,
        workerOrder: c.workerOrder ?? [],
      }),
    ),
    workers: workers.map((w) =>
      desktopBookingWorkerSchema.parse({
        id: w.id,
        index: w.index,
        label: w.label,
        fullName: w.fullName,
        ...(w.email ? { email: w.email } : {}),
        breakTimeDuration: w.breakTimeDuration,
        isWaitingList: w.isWaitingList,
        treatments: w.treatments,
      }),
    ),
    processes: normalizedProcesses,
    treatments,
    equipments: equipments.map((e) =>
      desktopBookingEquipmentSchema.parse({
        id: e.id,
        label: e.label,
        installations: e.installations,
      }),
    ),
    promotions: promotions.map((p) =>
      desktopBookingPromotionSchema.parse({
        id: p.id,
        title: p.title,
        from: p.from,
        to: p.to,
        created: p.created,
        discounts: p.discounts,
      }),
    ),
    bonusCards,
    calendarId,
    dayShifts,
    bookings,
    editableCenters:
      desktopUser.kind === "worker"
        ? []
        : editablePhysicalCenters.map((c) => ({
            id: legacyCenterIdSchema.parse(c.id),
            label: c.label,
            color: c.color,
          })),
    allowedCenterIds:
      desktopUser.kind === "worker"
        ? []
        : allowedCenters.length === 0
          ? centers.map((c) => c.id)
          : allowedCenters,
    restrictedWorkerId,
  });
}

/** Fetches a single booking by ID for the booking detail editor (`/citas/:workerId/:eventId`). */
const BOOKINGS_LOGS_COLLECTION = "bookings-logs";

/**
 * Ensures the indexes backing {@link fetchDesktopBookingsDayRevision}. Built in the
 * background so the legacy `bookings-logs` collection is never locked (Mongo 3.6).
 */
export async function ensureDesktopBookingsIndexes(db: Db): Promise<void> {
  const logs = db.collection(BOOKINGS_LOGS_COLLECTION);
  await Promise.all([
    logs.createIndex(
      { "event.start": 1, timestamp: -1 },
      { name: "event_start_timestamp", background: true },
    ),
    logs.createIndex(
      { previousStart: 1, timestamp: -1 },
      { name: "previous_start_timestamp", background: true, sparse: true },
    ),
  ]);
}

/**
 * Returns an opaque revision for a Citas day: `<latest log timestamp>-<log count>` over
 * every `bookings-logs` entry whose booking starts (or started, for moves) that day.
 * Any create/update/delete from desktop or web changes it, so clients can poll this
 * cheaply and reload the full day only when it differs.
 */
export async function fetchDesktopBookingsDayRevision(
  db: Db,
  dateStr: string,
): Promise<DesktopBookingsDayRevisionResponse> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const range = { $gte: dayStartMs, $lte: dayEndMs };
  const [summary] = await db
    .collection(BOOKINGS_LOGS_COLLECTION)
    .aggregate<{ latest: unknown; count: unknown }>([
      { $match: { $or: [{ "event.start": range }, { previousStart: range }] } },
      { $group: { _id: null, latest: { $max: "$timestamp" }, count: { $sum: 1 } } },
    ])
    .toArray();

  const latest = typeof summary?.latest === "number" ? summary.latest : 0;
  const count = typeof summary?.count === "number" ? summary.count : 0;
  return desktopBookingsDayRevisionResponseSchema.parse({
    date: dateStr,
    revision: `${latest}-${count}`,
  });
}

export function fetchDesktopBookingById(
  db: Db,
  input: DesktopBookingByIdInput,
): ResultAsync<DesktopBookingEvent, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bookings").findOne(buildMongoIdFilter(input.id)),
      db
        .collection("treatments")
        .find({ deleted: { $ne: true } })
        .toArray(),
      db
        .collection("processes")
        .find({ deleted: { $ne: true } })
        .toArray(),
    ]),
    "Failed to load booking",
  ).andThen(([rawBooking, rawTreatments, rawProcesses]) => {
    if (!rawBooking) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cita no encontrada", service: "desktop-bookings" }),
      );
    }

    const row = rawBooking as Record<string, unknown>;
    return fromMongoPromise(
      fetchClientsLookupForBookings(db, [row]),
      "Failed to load booking client",
    ).andThen((clientLookups) => {
      const treatments = mapRawTreatments(rawTreatments);
      const processes = parseDocs(rawProcesses, (d) => processDocSchema.parse(d)).map((p) => ({
        processId: p.processId,
        treatments: p.treatments,
      }));
      const normalized = normalizeBookingEvent(row, clientLookups, treatments, processes);
      if (!normalized) {
        return errAsync(
          apiError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Invalid booking document",
            service: "desktop-bookings",
          }),
        );
      }
      return ResultAsync.fromSafePromise(Promise.resolve(normalized));
    });
  });
}

async function checkAdminSlotAvailability(
  db: Db,
  params: {
    workerId: string;
    start: number;
    end: number;
    excludeBookingId?: string;
  },
): Promise<
  | { ok: true; worker: ReturnType<typeof workerDocSchema.parse>; centerIndex: number }
  | { ok: false; reason: string }
> {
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

  const workers = parseDocs(rawWorkers, (doc) => workerDocSchema.parse(doc));
  const worker = workers.find((w) => w.id === params.workerId);
  if (!worker) {
    return { ok: false, reason: "Trabajadora no encontrada" };
  }

  const calendars = parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));
  const closures = parseDocs(rawClosures, (doc) => closureDocSchema.parse(doc));
  const { dayShifts } = resolveAdminDaySchedule(calendars, closures, centers, dateStr);

  const shift = dayShifts.find((s) => s.workerIndex === worker.index);
  if (!shift || shift.to <= shift.from) {
    return { ok: false, reason: "La trabajadora no tiene turno disponible en ese horario" };
  }

  const shiftStartMs = madridLocalToUtcMs(dateStr, shift.from);
  const shiftEndMs = madridLocalToUtcMs(dateStr, shift.to);
  if (params.start < shiftStartMs || params.end > shiftEndMs) {
    return { ok: false, reason: "El horario está fuera del turno de la trabajadora" };
  }

  for (const raw of rawDayBookings) {
    const b = raw as Record<string, unknown>;
    const bid = asIdString(b._id);
    if (params.excludeBookingId && bid === params.excludeBookingId) continue;
    if (b.processId === 96) continue;
    const bStart = typeof b.start === "number" ? b.start : Number.NaN;
    const bEnd = typeof b.end === "number" ? b.end : Number.NaN;
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) continue;
    if (adminRangesOverlap(params.start, params.end, bStart, bEnd)) {
      return { ok: false, reason: "Parece que ya hay una cita en esas horas" };
    }
  }

  return { ok: true, worker, centerIndex: shift.centerIndex };
}

/** Creates a booking (appointment, note, break, closure, holiday) from the desktop Citas UI. */
export function createDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingCreateInput,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): ResultAsync<DesktopBookingEvent, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  if (input.end <= input.start) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La hora de fin debe ser posterior a la de inicio",
        service: "desktop-bookings",
      }),
    );
  }

  return fromMongoPromise(
    (async () => {
      let matchedCenterIndex = -1;
      if (!input.skipCheckAvailability) {
        const check = await checkAdminSlotAvailability(db, {
          workerId: input.workerId,
          start: input.start,
          end: input.end,
        });
        if (!check.ok) {
          throw new Error(`CONFLICT:${check.reason}`);
        }
        matchedCenterIndex = check.centerIndex;
      }

      const cleanClientId = input.clientId.trim();
      const storedClientId = cleanClientId
        ? ObjectId.isValid(cleanClientId)
          ? new ObjectId(cleanClientId)
          : cleanClientId
        : "";

      const durationHours = Math.max(0.25, (input.end - input.start) / (60 * 60 * 1000));
      const newId = new ObjectId();

      const insertDoc = {
        _id: newId,
        workerId: input.workerId,
        summary: input.summary,
        start: input.start,
        end: input.end,
        duration: durationHours,
        label: input.label,
        processId: input.processId,
        clientId: storedClientId,
        treatments: input.treatments,
        email: input.email.trim().toLowerCase(),
        blockedWith: input.blockedWith,
        reminderSent: "none",
        created: nowMs,
        source: "admin" as const,
      };

      await db.collection("bookings").insertOne(insertDoc);

      await db
        .collection("bookings-logs")
        .insertOne({
          timestamp: nowMs,
          action: "insert",
          source: "admin",
          event: { ...insertDoc, _id: newId.toHexString() },
          session: buildBookingLogSession(desktopUser),
        })
        .catch(() => {});

      const [rawTreatments, rawProcesses, clientLookups] = await Promise.all([
        db
          .collection("treatments")
          .find({ deleted: { $ne: true } })
          .toArray(),
        db
          .collection("processes")
          .find({ deleted: { $ne: true } })
          .toArray(),
        fetchClientsLookupForBookings(db, [insertDoc]),
      ]);

      const treatments = mapRawTreatments(rawTreatments);
      const processes = parseDocs(rawProcesses, (d) => processDocSchema.parse(d)).map((p) => ({
        processId: p.processId,
        treatments: p.treatments,
      }));

      if (input.sendConfirmationEmail && options.mailer) {
        const matchedClient =
          (cleanClientId ? clientLookups.byId.get(cleanClientId) : undefined) ??
          (insertDoc.email ? clientLookups.byEmail.get(insertDoc.email) : undefined);
        const recipientEmail = matchedClient?.email || insertDoc.email;

        if (recipientEmail) {
          const [centers, rawWorkers, rawCalendars, rawClosures] = await Promise.all([
            fetchActivePhysicalCenters(db),
            db
              .collection("workers")
              .find({ deleted: { $ne: true } })
              .toArray(),
            db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
            db.collection("closures").find({}).toArray(),
          ]);

          if (matchedCenterIndex < 0) {
            const workers = parseDocs(rawWorkers, (doc) => workerDocSchema.parse(doc));
            const worker = workers.find((w) => w.id === input.workerId);
            if (worker) {
              const dateStr = getMadridDateParts(input.start).dateStr;
              const calendars = parseDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));
              const closures = parseDocs(rawClosures, (doc) => closureDocSchema.parse(doc));
              const { dayShifts } = resolveAdminDaySchedule(calendars, closures, centers, dateStr);
              matchedCenterIndex =
                dayShifts.find((s) => s.workerIndex === worker.index)?.centerIndex ?? -1;
            }
          }

          const center = centers.find((c) => c.index === matchedCenterIndex) ?? centers[0];
          if (center) {
            const trtTitles = input.treatments
              .map((tid) => treatments.find((t) => t.id === tid)?.title)
              .filter((t): t is string => Boolean(t));
            const summaryText = trtTitles.join(", ") || input.summary || "Cita en In&Out Belleza";
            const startParts = getMadridDateParts(input.start);
            const endParts = getMadridDateParts(input.end);
            const clientName =
              [matchedClient?.name, matchedClient?.surname].filter(Boolean).join(" ").trim() ||
              recipientEmail;

            const payload = buildBookingConfirmationEmailMessage({
              bookingId: newId.toHexString(),
              email: recipientEmail,
              clientName,
              summary: summaryText,
              centerLabel: center.label,
              centerAddress: center.address,
              startMs: input.start,
              endMs: input.end,
              timeLabel: startParts.timeLabel,
              endTimeLabel: endParts.timeLabel,
              locale: "es",
            });
            await options.mailer.sendEmail(payload).catch(() => {});
          }
        }
      }

      const normalized = normalizeBookingEvent(
        { ...insertDoc, _id: newId.toHexString() },
        clientLookups,
        treatments,
        processes,
      );
      if (!normalized) throw new Error("Failed to normalize created booking");
      return normalized;
    })(),
    "Failed to create booking",
  ).mapErr((err) => {
    const orig = err.originalError;
    if (orig instanceof Error && orig.message.startsWith("CONFLICT:")) {
      return apiError({
        code: "CONFLICT",
        message: orig.message.slice("CONFLICT:".length),
        service: "desktop-bookings",
      });
    }
    return err;
  });
}

/** Updates an existing booking (time/worker drag-drop, edit form, or note summary). */
export function updateDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingUpdateInput,
  nowMs = Date.now(),
): ResultAsync<DesktopBookingEvent, ApiError> {
  if (input.end <= input.start) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La hora de fin debe ser posterior a la de inicio",
        service: "desktop-bookings",
      }),
    );
  }

  return fromMongoPromise(
    db.collection("bookings").findOne(buildMongoIdFilter(input.id)),
    "Failed to load booking",
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cita no encontrada", service: "desktop-bookings" }),
      );
    }

    const row = existing as Record<string, unknown>;
    const existingId = asIdString(row._id);

    return fromMongoPromise(
      (async () => {
        if (!input.skipCheckAvailability) {
          const check = await checkAdminSlotAvailability(db, {
            workerId: input.workerId,
            start: input.start,
            end: input.end,
            excludeBookingId: existingId,
          });
          if (!check.ok) {
            throw new Error(`CONFLICT:${check.reason}`);
          }
        }

        const cleanClientId = input.clientId.trim();
        const storedClientId = cleanClientId
          ? ObjectId.isValid(cleanClientId)
            ? new ObjectId(cleanClientId)
            : cleanClientId
          : "";

        const durationHours = Math.max(0.25, (input.end - input.start) / (60 * 60 * 1000));
        const updates = {
          workerId: input.workerId,
          summary: input.summary,
          start: input.start,
          end: input.end,
          duration: durationHours,
          label: input.label,
          processId: input.processId,
          clientId: storedClientId,
          treatments: input.treatments,
          email: input.email.trim().toLowerCase(),
          blockedWith: input.blockedWith,
        };

        await db.collection("bookings").updateOne(buildMongoIdFilter(input.id), { $set: updates });

        const merged = { ...row, ...updates, _id: existingId };
        // Keep the original start so the day the booking was moved away from also sees a new revision.
        const previousStart =
          typeof row.start === "number" && row.start !== updates.start ? row.start : undefined;
        await db
          .collection("bookings-logs")
          .insertOne({
            timestamp: nowMs,
            action: "update",
            source: "admin",
            event: merged,
            ...(previousStart !== undefined ? { previousStart } : {}),
            session: buildBookingLogSession(desktopUser),
          })
          .catch(() => {});

        const [rawTreatments, rawProcesses, clientLookups] = await Promise.all([
          db
            .collection("treatments")
            .find({ deleted: { $ne: true } })
            .toArray(),
          db
            .collection("processes")
            .find({ deleted: { $ne: true } })
            .toArray(),
          fetchClientsLookupForBookings(db, [merged]),
        ]);

        const treatments = mapRawTreatments(rawTreatments);
        const processes = parseDocs(rawProcesses, (d) => processDocSchema.parse(d)).map((p) => ({
          processId: p.processId,
          treatments: p.treatments,
        }));

        const normalized = normalizeBookingEvent(merged, clientLookups, treatments, processes);
        if (!normalized) throw new Error("Failed to normalize updated booking");
        return normalized;
      })(),
      "Failed to update booking",
    ).mapErr((err) => {
      const orig = err.originalError;
      if (orig instanceof Error && orig.message.startsWith("CONFLICT:")) {
        return apiError({
          code: "CONFLICT",
          message: orig.message.slice("CONFLICT:".length),
          service: "desktop-bookings",
        });
      }
      return err;
    });
  });
}

/** Deletes a booking and records an audit entry in `bookings-logs`. */
export function deleteDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingDeleteInput,
  nowMs = Date.now(),
): ResultAsync<DesktopBookingDeleteResponse, ApiError> {
  return fromMongoPromise(
    db.collection("bookings").findOne(buildMongoIdFilter(input.id)),
    "Failed to load booking",
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cita no encontrada", service: "desktop-bookings" }),
      );
    }

    const row = existing as Record<string, unknown>;
    const resolvedId = asIdString(row._id) || input.id.trim();

    return fromMongoPromise(
      (async () => {
        await db.collection("bookings").deleteOne(buildMongoIdFilter(input.id));
        await db
          .collection("bookings-logs")
          .insertOne({
            timestamp: nowMs,
            action: "delete",
            source: "admin-web",
            event: { ...row, _id: resolvedId },
            ...(input.motivation.trim() ? { motivation: input.motivation.trim() } : {}),
            session: buildBookingLogSession(desktopUser),
          })
          .catch(() => {});

        return desktopBookingDeleteResponseSchema.parse({
          deleted: true,
          id: resolvedId,
        });
      })(),
      "Failed to delete booking",
    );
  });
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
