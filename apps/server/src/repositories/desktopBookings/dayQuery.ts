import {
  apiError,
  calendarDocSchema,
  closureDocSchema,
  desktopBookingCenterSchema,
  desktopBookingEquipmentSchema,
  desktopBookingProcessSchema,
  desktopBookingPromotionSchema,
  desktopBookingsDayResponseSchema,
  desktopBookingsDayRevisionResponseSchema,
  desktopBookingWorkerSchema,
  equipmentDocSchema,
  legacyCenterIdSchema,
  processDocSchema,
  promotionDocSchema,
  workerDocSchema,
  type ApiError,
  type DesktopBookingByIdInput,
  type DesktopBookingEvent,
  type DesktopBookingsDayResponse,
  type DesktopBookingsDayRevisionResponse,
  type DesktopUser,
  type EquipmentDoc,
  type PromotionDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDayRange } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { resolveDesktopAllowedCenters } from "../desktopAuth.js";
import {
  asCleanString,
  buildMongoIdFilter,
  fetchClientsLookupForBookings,
  mapRawBonusCards,
  mapRawTreatments,
  normalizeBookingEvent,
  parseCollectionDocs,
} from "./bookingNormalization.js";
import { resolveAdminDaySchedule } from "./daySchedule.js";
import { applyPaidFlagsToBookings, fetchDayPaymentRows } from "./paidMatching.js";

const BOOKINGS_LOGS_COLLECTION = "bookings-logs";

function fetchActiveCollection(db: Db, collectionName: string) {
  return db
    .collection(collectionName)
    .find({ deleted: { $ne: true } })
    .toArray();
}

async function loadDaySnapshotCollections(db: Db, dayStartMs: number, dayEndMs: number) {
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
    payments,
  ] = await Promise.all([
    fetchActivePhysicalCenters(db),
    db
      .collection("workers")
      .find({ deleted: { $ne: true } })
      .sort({ index: 1 })
      .toArray(),
    fetchActiveCollection(db, "processes"),
    fetchActiveCollection(db, "treatments"),
    fetchActiveCollection(db, "equipments"),
    fetchActiveCollection(db, "promotions"),
    fetchActiveCollection(db, "bonusCards"),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("closures")
      .find({ from: { $lte: dayEndMs }, to: { $gte: dayStartMs } })
      .toArray(),
    db
      .collection("bookings")
      .find({ start: { $lt: dayEndMs + 1 }, end: { $gt: dayStartMs } })
      .toArray(),
    fetchDayPaymentRows(db, dayStartMs, dayEndMs),
  ]);

  return {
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
    payments,
  };
}

function resolveRestrictedWorkerId(
  desktopUser: DesktopUser,
  workers: readonly WorkerDoc[],
): string | null {
  if (desktopUser.kind !== "worker") return null;

  const byId = workers.find(
    (worker) => worker._id === desktopUser.id || worker.id === desktopUser.id,
  );
  if (byId) return byId.id;

  const workerEmail = desktopUser.otp[0]?.trim().toLowerCase() ?? "";
  if (workerEmail) {
    const byEmail = workers.find((worker) => worker.email?.trim().toLowerCase() === workerEmail);
    if (byEmail) return byEmail.id;
  }

  return desktopUser.id;
}

function buildDesktopCenterScopes(
  desktopUser: DesktopUser,
  centers: Awaited<ReturnType<typeof fetchActivePhysicalCenters>>,
) {
  if (desktopUser.kind === "worker") {
    return { editableCenters: [], allowedCenterIds: [] };
  }

  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);
  const editablePhysicalCenters =
    allowedCenters.length === 0
      ? centers
      : centers.filter((center) => allowedCenters.includes(center.id));

  return {
    editableCenters: editablePhysicalCenters.map((center) => ({
      id: legacyCenterIdSchema.parse(center.id),
      label: center.label,
      color: center.color,
    })),
    allowedCenterIds:
      allowedCenters.length === 0 ? centers.map((center) => center.id) : allowedCenters,
  };
}

function mapCatalogSummaries(params: {
  centers: Awaited<ReturnType<typeof fetchActivePhysicalCenters>>;
  workers: readonly WorkerDoc[];
  equipments: readonly EquipmentDoc[];
  promotions: readonly PromotionDoc[];
}) {
  return {
    centers: params.centers.map((center) =>
      desktopBookingCenterSchema.parse({
        id: center.id,
        index: center.index,
        label: center.label,
        color: center.color,
        rooms: center.rooms,
        workerOrder: center.workerOrder ?? [],
      }),
    ),
    workers: params.workers.map((worker) =>
      desktopBookingWorkerSchema.parse({
        id: worker.id,
        index: worker.index,
        label: worker.label,
        fullName: worker.fullName,
        ...(worker.email ? { email: worker.email } : {}),
        breakTimeDuration: worker.breakTimeDuration,
        isWaitingList: worker.isWaitingList,
        treatments: worker.treatments,
      }),
    ),
    equipments: params.equipments.map((equipment) =>
      desktopBookingEquipmentSchema.parse({
        id: equipment.id,
        label: equipment.label,
        installations: equipment.installations,
      }),
    ),
    promotions: params.promotions.map((promotion) =>
      desktopBookingPromotionSchema.parse({
        id: promotion.id,
        title: promotion.title,
        from: promotion.from,
        to: promotion.to,
        created: promotion.created,
        discounts: promotion.discounts,
      }),
    ),
  };
}

function parseDayCatalogSnapshot(snapshot: Awaited<ReturnType<typeof loadDaySnapshotCollections>>) {
  const workers = parseCollectionDocs(snapshot.rawWorkers, (doc) => workerDocSchema.parse(doc));
  const rawProcesses = parseCollectionDocs(snapshot.rawProcesses, (doc) =>
    processDocSchema.parse(doc),
  );
  const processes = rawProcesses.map((item) =>
    desktopBookingProcessSchema.parse({
      processId: item.processId,
      summary: item.summary,
      duration: item.duration,
      treatments: item.treatments,
    }),
  );

  return {
    workers,
    processes,
    treatments: mapRawTreatments(snapshot.rawTreatments),
    equipments: parseCollectionDocs(snapshot.rawEquipments, (doc) => equipmentDocSchema.parse(doc)),
    promotions: parseCollectionDocs(snapshot.rawPromotions, (doc) => promotionDocSchema.parse(doc)),
    calendars: parseCollectionDocs(snapshot.rawCalendars, (doc) => calendarDocSchema.parse(doc)),
    closures: parseCollectionDocs(snapshot.rawClosures, (doc) => closureDocSchema.parse(doc)),
    bonusCards: mapRawBonusCards(snapshot.rawBonusCards),
  };
}

/** Fetches calendar shifts, catalog metadata, and all bookings for a Madrid date (`YYYY-MM-DD`). */
export async function fetchDesktopBookingsDay(
  db: Db,
  desktopUser: DesktopUser,
  dateStr: string,
): Promise<DesktopBookingsDayResponse> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const snapshot = await loadDaySnapshotCollections(db, dayStartMs, dayEndMs);
  const catalog = parseDayCatalogSnapshot(snapshot);

  const restrictedWorkerId = resolveRestrictedWorkerId(desktopUser, catalog.workers);
  const scopedBookings = restrictedWorkerId
    ? snapshot.rawBookings.filter(
        (booking) =>
          asCleanString((booking as Record<string, unknown>).workerId) === restrictedWorkerId,
      )
    : snapshot.rawBookings;

  const clientLookups = await fetchClientsLookupForBookings(
    db,
    scopedBookings as Record<string, unknown>[],
  );

  const bookings = scopedBookings
    .map((raw) =>
      normalizeBookingEvent(
        raw as Record<string, unknown>,
        clientLookups,
        catalog.treatments,
        catalog.processes,
      ),
    )
    .filter((event): event is DesktopBookingEvent => event !== null);
  applyPaidFlagsToBookings(bookings, snapshot.payments);

  const { calendarId, dayShifts } = resolveAdminDaySchedule(
    catalog.calendars,
    catalog.closures,
    snapshot.centers,
    dateStr,
  );

  return desktopBookingsDayResponseSchema.parse({
    date: dateStr,
    ...mapCatalogSummaries({
      centers: snapshot.centers,
      workers: catalog.workers,
      equipments: catalog.equipments,
      promotions: catalog.promotions,
    }),
    processes: catalog.processes,
    treatments: catalog.treatments,
    bonusCards: catalog.bonusCards,
    calendarId,
    dayShifts,
    bookings,
    ...buildDesktopCenterScopes(desktopUser, snapshot.centers),
    restrictedWorkerId,
  });
}

/**
 * Ensures the indexes backing {@link fetchDesktopBookingsDayRevision}. Built in the
 * background so the legacy `bookings-logs` collection is never locked (Mongo 3.6).
 */
export async function ensureDesktopBookingsIndexes(db: Db): Promise<void> {
  const logs = db.collection(BOOKINGS_LOGS_COLLECTION);
  const specs: Array<[Record<string, 1 | -1>, string, boolean?]> = [
    [{ "event.start": 1, timestamp: -1 }, "event_start_timestamp"],
    [{ previousStart: 1, timestamp: -1 }, "previous_start_timestamp", true],
    [{ timestamp: -1 }, "timestamp_desc"],
    [{ "event._id": 1, timestamp: -1 }, "event_id_timestamp"],
    [{ "event.clientId": 1, timestamp: -1 }, "event_client_timestamp", true],
  ];
  await Promise.all(
    specs.map(([spec, name, sparse]) =>
      logs.createIndex(spec, { name, background: true, ...(sparse ? { sparse: true } : {}) }),
    ),
  );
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

/** Fetches a single booking by ID for the booking detail editor (`/citas/:workerId/:eventId`). */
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
      const processes = parseCollectionDocs(rawProcesses, (doc) => processDocSchema.parse(doc)).map(
        (item) => ({
          processId: item.processId,
          treatments: item.treatments,
        }),
      );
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
