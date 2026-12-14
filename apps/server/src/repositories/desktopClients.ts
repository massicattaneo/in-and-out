import {
  apiError,
  calendarDocSchema,
  desktopClientDetailSchema,
  desktopClientSummarySchema,
  desktopClientsPageSchema,
  desktopTodayBookingsResponseSchema,
  type ApiError,
  type CalendarDoc,
  type DesktopClientCreateInput,
  type DesktopClientDetail,
  type DesktopClientSummary,
  type DesktopClientUpdateInput,
  type DesktopClientsPage,
  type DesktopTodayBooking,
  type DesktopTodayBookingsResponse,
  type DesktopUser,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import { getMadridDateParts, getMadridDayRange, resolveDayCalendarSlots } from "./booking.js";
import { fetchActivePhysicalCenters } from "./centers.js";

const IGNORED_CLIENT_BOOKING_PROCESS_IDS = new Set([96, 99, 100, 101, 102]);

function asCleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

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

function normalizeClientDoc(raw: Record<string, unknown>): DesktopClientSummary | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  return desktopClientSummarySchema.parse({
    id,
    name: typeof raw.name === "string" ? raw.name : "",
    surname: typeof raw.surname === "string" ? raw.surname : "",
    tel: typeof raw.tel === "string" ? raw.tel : "",
    email: typeof raw.email === "string" ? raw.email : "",
    user: typeof raw.user === "string" ? raw.user : "",
  });
}

const ACCENT_EQUIVALENTS: Record<string, string> = {
  a: "[aáàäâ]",
  e: "[eéèëê]",
  i: "[iíìïî]",
  o: "[oóòöô]",
  u: "[uúùüû]",
  n: "[nñ]",
  c: "[cç]",
};

function buildAccentInsensitiveWordRegex(word: string): RegExp {
  const folded = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  let pattern = "";
  for (const ch of folded) {
    const mapped = ACCENT_EQUIVALENTS[ch];
    if (mapped) {
      pattern += mapped;
    } else {
      pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(pattern, "i");
}

function buildDesktopClientsFilter(search?: string): Record<string, unknown> {
  const baseFilter: Record<string, unknown> = {
    deleted: { $ne: true },
    isSmartInactive: { $ne: true },
  };
  const words = (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 6);

  if (words.length === 0) return baseFilter;

  const wordFilters = words.map((word) => {
    const rx = buildAccentInsensitiveWordRegex(word);
    return {
      $or: [{ name: rx }, { surname: rx }, { tel: rx }, { email: rx }],
    };
  });

  return {
    ...baseFilter,
    $and: wordFilters,
  };
}

/**
 * Fetches a paginated, case/accent-insensitive sorted slice of active clients for the desktop UI.
 */
export async function fetchDesktopClientsPage(
  db: Db,
  options: { offset?: number; limit?: number; search?: string } = {},
): Promise<DesktopClientsPage> {
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const limit = Math.min(200, Math.max(1, Math.trunc(options.limit ?? 50)));
  const filter = buildDesktopClientsFilter(options.search);
  const usersCol = db.collection("users");

  const [total, rawClients] = await Promise.all([
    usersCol.countDocuments(filter),
    usersCol
      .find(filter, {
        projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1, user: 1 },
        collation: { locale: "es", strength: 1 },
      })
      .sort({ name: 1, surname: 1, _id: 1 })
      .skip(offset)
      .limit(limit)
      .toArray(),
  ]);

  const items: DesktopClientSummary[] = [];
  for (const raw of rawClients) {
    const normalized = normalizeClientDoc(raw as Record<string, unknown>);
    if (normalized) items.push(normalized);
  }

  const nextOffset =
    rawClients.length > 0 && offset + rawClients.length < total ? offset + rawClients.length : null;

  return desktopClientsPageSchema.parse({
    items,
    total,
    nextOffset,
  });
}

function asOptionalTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function buildDesktopClientIdFilter(trimmedId: string) {
  return ObjectId.isValid(trimmedId)
    ? { $or: [{ _id: new ObjectId(trimmedId) }, { _id: trimmedId as unknown as ObjectId }] }
    : { _id: trimmedId as unknown as ObjectId };
}

/** Fetches a single client's basic profile details for `/clientes/:id`. */
export async function fetchDesktopClientById(
  db: Db,
  clientId: string,
): Promise<DesktopClientDetail | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const filter = buildDesktopClientIdFilter(trimmed);

  const [rawClient, rawCenters] = await Promise.all([
    db.collection("users").findOne(filter),
    db.collection("centers").find({}).toArray(),
  ]);

  if (!rawClient) return null;
  const doc = rawClient as Record<string, unknown>;
  const id = asIdString(doc._id);
  if (!id) return null;

  const notifications =
    doc.notifications !== null && typeof doc.notifications === "object"
      ? (doc.notifications as Record<string, unknown>)
      : null;
  const wantsNewsletter = notifications?.promotions !== "none";
  const inactive = doc.deleted === true || doc.isSmartInactive === true;

  const userSource = typeof doc.user === "string" ? doc.user : "";
  const lastVisitedCenterIndex =
    typeof doc.lastVisitedCenterIndex === "number" ? doc.lastVisitedCenterIndex : undefined;

  const matchedCenter = rawCenters.find((center) => {
    const row = center as Record<string, unknown>;
    if (lastVisitedCenterIndex !== undefined) {
      return row.index === lastVisitedCenterIndex;
    }
    return row.id === userSource;
  }) as Record<string, unknown> | undefined;

  const rawStats =
    doc.stats !== null && typeof doc.stats === "object"
      ? (doc.stats as {
          firstVisited?: unknown;
          visitsCount?: unknown;
          visitsCountYear?: unknown;
          avgDaysBetweenVisits?: unknown;
          totalSpentYear?: unknown;
          favoriteCenterIndex?: unknown;
          lastWorkerId?: unknown;
          favoriteWorkerId?: unknown;
          favoriteTreatmentId?: unknown;
          updatedAt?: unknown;
        })
      : null;

  let statsSummary: DesktopClientDetail["stats"];
  if (rawStats && typeof rawStats.updatedAt === "number" && rawStats.updatedAt > 0) {
    const visitsCount =
      typeof rawStats.visitsCount === "number" && rawStats.visitsCount >= 0
        ? Math.trunc(rawStats.visitsCount)
        : 0;
    const visitsCountYear =
      typeof rawStats.visitsCountYear === "number" && rawStats.visitsCountYear >= 0
        ? Math.trunc(rawStats.visitsCountYear)
        : 0;
    const totalSpentYear =
      typeof rawStats.totalSpentYear === "number" && Number.isFinite(rawStats.totalSpentYear)
        ? rawStats.totalSpentYear
        : 0;

    // Qualitative loyalty indicator only — monetary spend is intentionally never exposed to center UI.
    const tier: NonNullable<DesktopClientDetail["stats"]>["tier"] =
      visitsCountYear >= 5 || totalSpentYear >= 400
        ? "vip"
        : visitsCountYear >= 3 || totalSpentYear >= 200
          ? "frequent"
          : visitsCount >= 2
            ? "regular"
            : visitsCount === 1
              ? "new"
              : null;

    const lastVisitedMs = asOptionalTimestamp(doc.lastVisited);
    const daysSinceLastVisit = lastVisitedMs
      ? (Date.now() - lastVisitedMs) / (24 * 60 * 60 * 1000)
      : null;
    const atRisk = Boolean(
      visitsCountYear >= 2 &&
      daysSinceLastVisit !== null &&
      daysSinceLastVisit >= 60 &&
      daysSinceLastVisit <= 180,
    );

    const favCenterIdx =
      typeof rawStats.favoriteCenterIndex === "number" ? rawStats.favoriteCenterIndex : undefined;
    const favCenter =
      favCenterIdx !== undefined
        ? (rawCenters.find(
            (center) => (center as Record<string, unknown>).index === favCenterIdx,
          ) as Record<string, unknown> | undefined)
        : undefined;

    const favWorkerId =
      typeof rawStats.favoriteWorkerId === "string" && rawStats.favoriteWorkerId.trim()
        ? rawStats.favoriteWorkerId.trim()
        : null;
    const lastWorkerId =
      typeof rawStats.lastWorkerId === "string" && rawStats.lastWorkerId.trim()
        ? rawStats.lastWorkerId.trim()
        : null;
    const favTreatmentId =
      typeof rawStats.favoriteTreatmentId === "string" && rawStats.favoriteTreatmentId.trim()
        ? rawStats.favoriteTreatmentId.trim()
        : null;

    const workerIdsToLookup = Array.from(
      new Set([favWorkerId, lastWorkerId].filter((v): v is string => Boolean(v))),
    );

    const [workerDocs, treatmentDoc] = await Promise.all([
      workerIdsToLookup.length > 0
        ? db
            .collection("workers")
            .find({ id: { $in: workerIdsToLookup } })
            .toArray()
            .catch(() => [])
        : Promise.resolve([]),
      favTreatmentId
        ? db
            .collection("treatments")
            .findOne({ id: favTreatmentId })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const workerNameById = new Map<string, string>();
    for (const w of workerDocs) {
      const wid = typeof w.id === "string" ? w.id : "";
      if (!wid) continue;
      const display =
        typeof w.label === "string" && w.label.trim()
          ? w.label.trim()
          : typeof w.fullName === "string" && w.fullName.trim()
            ? w.fullName.trim()
            : wid;
      workerNameById.set(wid, display);
    }

    statsSummary = {
      tier,
      atRisk,
      firstVisited: asOptionalTimestamp(rawStats.firstVisited),
      visitsCount,
      visitsCountYear,
      avgDaysBetweenVisits:
        typeof rawStats.avgDaysBetweenVisits === "number" &&
        Number.isFinite(rawStats.avgDaysBetweenVisits)
          ? rawStats.avgDaysBetweenVisits
          : null,
      favoriteCenterLabel: typeof favCenter?.label === "string" ? favCenter.label : null,
      favoriteWorkerName: favWorkerId ? (workerNameById.get(favWorkerId) ?? favWorkerId) : null,
      lastWorkerName: lastWorkerId ? (workerNameById.get(lastWorkerId) ?? lastWorkerId) : null,
      favoriteTreatmentTitle:
        treatmentDoc && typeof treatmentDoc.title === "string" && treatmentDoc.title.trim()
          ? treatmentDoc.title.trim()
          : favTreatmentId,
    };
  }

  return desktopClientDetailSchema.parse({
    id,
    name: typeof doc.name === "string" ? doc.name : "",
    surname: typeof doc.surname === "string" ? doc.surname : "",
    tel: typeof doc.tel === "string" ? doc.tel : "",
    email: typeof doc.email === "string" ? doc.email : "",
    user: userSource,
    notes: typeof doc.notes === "string" ? doc.notes : "",
    wantsNewsletter,
    inactive,
    created: asOptionalTimestamp(doc.created),
    lastVisited: asOptionalTimestamp(doc.lastVisited),
    lastVisitedCenterLabel: typeof matchedCenter?.label === "string" ? matchedCenter.label : null,
    lastActionOnline: asOptionalTimestamp(doc.lastActionOnline),
    ...(statsSummary ? { stats: statsSummary } : {}),
  });
}

/** Updates a single client's basic profile details from `/clientes/:id` and returns the updated record. */
export async function updateDesktopClient(
  db: Db,
  input: DesktopClientUpdateInput,
): Promise<DesktopClientDetail | null> {
  const trimmed = input.id.trim();
  if (!trimmed) return null;

  const filter = buildDesktopClientIdFilter(trimmed);
  const existing = await db.collection("users").findOne(filter);
  if (!existing) return null;

  const doc = existing as Record<string, unknown>;
  const existingNotifications =
    doc.notifications !== null && typeof doc.notifications === "object"
      ? (doc.notifications as Record<string, unknown>)
      : {};
  const nextPromotions = input.wantsNewsletter
    ? existingNotifications.promotions === "push"
      ? "push"
      : "email"
    : "none";
  const nextNotifications = {
    bookReminder: existingNotifications.bookReminder === "push" ? "push" : "email",
    ...existingNotifications,
    promotions: nextPromotions,
  };

  await db.collection("users").updateOne(filter, {
    $set: {
      name: input.name.trim(),
      surname: input.surname.trim(),
      tel: input.tel.trim(),
      email: input.email.trim().toLowerCase(),
      notes: input.notes.trim(),
      notifications: nextNotifications,
    },
  });

  return fetchDesktopClientById(db, trimmed);
}

/**
 * Soft-deletes a client from `users`, preserving historical records (`cash`, `bookings`, `orders`, `bonus`)
 * while marking the client inactive/deleted and freeing their email address (backed up into `_email`).
 */
export async function deleteDesktopClient(
  db: Db,
  clientId: string,
): Promise<DesktopClientDetail | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const filter = buildDesktopClientIdFilter(trimmed);
  const existing = await db.collection("users").findOne(filter);
  if (!existing) return null;

  const doc = existing as Record<string, unknown>;
  const existingEmail = typeof doc.email === "string" ? doc.email.trim() : "";

  const updateFields: Record<string, unknown> = {
    active: false,
    privacy: false,
    deleted: true,
    email: "",
  };
  if (existingEmail) {
    updateFields._email = existingEmail;
  }

  await db.collection("users").updateOne(filter, {
    $set: updateFields,
  });

  return fetchDesktopClientById(db, trimmed);
}

function escapeEmailRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Creates a new client in `users` from the desktop `+` button and returns its detail DTO. */
export function createDesktopClient(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientCreateInput,
): ResultAsync<DesktopClientDetail, ApiError> {
  const cleanEmail = input.email.trim().toLowerCase();

  const duplicateCheck = cleanEmail
    ? fromMongoPromise(
        db.collection("users").findOne({
          deleted: { $ne: true },
          isSmartInactive: { $ne: true },
          $or: [
            { email: cleanEmail },
            { email: new RegExp(`^${escapeEmailRegex(cleanEmail)}$`, "i") },
          ],
        }),
        "Failed to verify duplicate email",
      )
    : okAsync(null);

  return duplicateCheck.andThen((existing) => {
    if (existing) {
      return errAsync(
        apiError({
          code: "CONFLICT",
          message: "Ya existe un cliente con este email",
          service: "desktop-clients",
        }),
      );
    }

    return fromMongoPromise(
      (async () => {
        const physicalCenters =
          desktopUser.kind === "center" ? [] : await fetchActivePhysicalCenters(db);
        const originUser =
          desktopUser.kind === "center" ? desktopUser.id : (physicalCenters[0]?.id ?? "salitre");

        const newId = new ObjectId();
        await db.collection("users").insertOne({
          _id: newId,
          created: Date.now(),
          email: cleanEmail,
          name: input.name.trim(),
          surname: input.surname.trim(),
          tel: input.tel.trim(),
          notes: input.notes.trim(),
          lang: "es",
          privacy: false,
          user: originUser,
          notifications: {
            bookReminder: "email",
            promotions: input.wantsNewsletter ? "email" : "none",
          },
        });

        const created = await fetchDesktopClientById(db, newId.toHexString());
        if (!created) throw new Error("Failed to load created client");
        return created;
      })(),
      "Failed to create client",
    );
  });
}

interface RawWorkerRow {
  id?: unknown;
  index?: unknown;
  label?: unknown;
}

interface RawTreatmentRow {
  id?: unknown;
  title?: unknown;
  equipments?: unknown;
}

interface RawProcessRow {
  processId?: unknown;
  treatments?: unknown;
}

interface RawBookingRow {
  _id?: unknown;
  workerId?: unknown;
  summary?: unknown;
  start?: unknown;
  end?: unknown;
  label?: unknown;
  processId?: unknown;
  clientId?: unknown;
  treatments?: unknown;
  email?: unknown;
  blockedWith?: unknown;
}

function resolveEventProcessId(
  treatmentIds: readonly string[],
  rawProcessId: number,
  treatments: readonly RawTreatmentRow[],
  processes: readonly RawProcessRow[],
): number {
  const procTreatments = processes.find((p) => p.processId === rawProcessId)?.treatments ?? [];
  const ids =
    treatmentIds.length > 0
      ? treatmentIds
      : Array.isArray(procTreatments)
        ? procTreatments.filter((t): t is string => typeof t === "string")
        : [];

  const directProcess = processes.find(
    (p) =>
      Array.isArray(p.treatments) &&
      p.treatments.some((t) => typeof t === "string" && ids.includes(t)),
  );
  if (typeof directProcess?.processId === "number") {
    return directProcess.processId;
  }

  const equipmentIds = new Set<string>();
  for (const id of ids) {
    const trt = treatments.find((t) => t.id === id);
    if (Array.isArray(trt?.equipments)) {
      for (const eq of trt.equipments) {
        if (typeof eq === "string" && eq) equipmentIds.add(eq);
      }
    }
  }
  const firstEq = equipmentIds.values().next().value;
  if (!firstEq) return rawProcessId || 98;

  const matchingTrtIds = new Set(
    treatments
      .filter((t) => Array.isArray(t.equipments) && t.equipments.includes(firstEq))
      .map((t) => t.id)
      .filter((id): id is string => typeof id === "string"),
  );
  const eqProcess = processes.find(
    (p) =>
      Array.isArray(p.treatments) &&
      p.treatments.some((t) => typeof t === "string" && matchingTrtIds.has(t)),
  );
  return typeof eqProcess?.processId === "number" ? eqProcess.processId : rawProcessId || 98;
}

function resolveEventDescription(
  booking: {
    treatmentIds: readonly string[];
    summary: string;
    label: string;
    processId: number;
  },
  treatmentTitleById: ReadonlyMap<string, string>,
  processes: readonly RawProcessRow[],
): string {
  if (booking.treatmentIds.length === 0 && booking.summary) return booking.summary;
  if (booking.treatmentIds.length === 0 && booking.label) return booking.label;
  if (booking.treatmentIds.length > 0) {
    const titles = booking.treatmentIds
      .map((id) => treatmentTitleById.get(id))
      .filter((t): t is string => Boolean(t));
    if (titles.length > 0) return titles.join(", ");
  }

  const proc = processes.find((p) => p.processId === booking.processId);
  if (Array.isArray(proc?.treatments) && proc.treatments.length > 0) {
    const titles = proc.treatments
      .filter((id): id is string => typeof id === "string")
      .map((id) => treatmentTitleById.get(id))
      .filter((t): t is string => Boolean(t));
    if (titles.length > 0) return titles.join(", ");
  }

  return "Sin descripcion";
}

async function fetchClientsForBookings(
  db: Db,
  bookings: readonly RawBookingRow[],
): Promise<DesktopClientSummary[]> {
  const objectIds: ObjectId[] = [];
  const stringIds = new Set<string>();
  const emails = new Set<string>();

  for (const booking of bookings) {
    const clientId = asCleanString(booking.clientId);
    if (clientId) {
      stringIds.add(clientId);
      if (ObjectId.isValid(clientId)) {
        objectIds.push(new ObjectId(clientId));
      }
    }
    const email = asCleanString(booking.email).toLowerCase();
    if (email) {
      emails.add(email);
    }
  }

  const orFilters: Array<Record<string, unknown>> = [];
  if (objectIds.length > 0) orFilters.push({ _id: { $in: objectIds } });
  if (stringIds.size > 0) orFilters.push({ _id: { $in: Array.from(stringIds) } });
  if (emails.size > 0) orFilters.push({ email: { $in: Array.from(emails) } });

  if (orFilters.length === 0) return [];

  const rawMatched = await db
    .collection("users")
    .find(
      { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
      { projection: { _id: 1, name: 1, surname: 1, tel: 1, email: 1, user: 1 } },
    )
    .toArray();

  const clients: DesktopClientSummary[] = [];
  for (const raw of rawMatched) {
    const normalized = normalizeClientDoc(raw as Record<string, unknown>);
    if (normalized) clients.push(normalized);
  }
  return clients;
}

/** Fetches today's active/upcoming appointments across the authorized physical beauty centers. */
export async function fetchDesktopTodayBookings(
  db: Db,
  options: { nowMs?: number; allowedCenters?: readonly string[] } = {},
): Promise<DesktopTodayBookingsResponse> {
  const nowMs = options.nowMs ?? Date.now();
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const [allCenters, rawWorkers, rawTreatments, rawProcesses, rawCalendars, rawBookings] =
    await Promise.all([
      fetchActivePhysicalCenters(db),
      db
        .collection("workers")
        .find({ deleted: { $ne: true } })
        .sort({ index: 1 })
        .toArray(),
      db
        .collection("treatments")
        .find({ deleted: { $ne: true } }, { projection: { id: 1, title: 1, equipments: 1 } })
        .toArray(),
      db
        .collection("processes")
        .find({ deleted: { $ne: true } }, { projection: { processId: 1, treatments: 1 } })
        .toArray(),
      db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
      db
        .collection("bookings")
        .find({
          start: { $lt: dayEndMs + 1 },
          end: { $gt: dayStartMs },
        })
        .toArray(),
    ]);

  const allowedSet =
    options.allowedCenters && options.allowedCenters.length > 0
      ? new Set(options.allowedCenters)
      : null;
  const visibleCenters = allowedSet ? allCenters.filter((c) => allowedSet.has(c.id)) : allCenters;
  const visibleCenterIds = new Set(visibleCenters.map((c) => c.id));

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const daySlots = resolveDayCalendarSlots(calendars, dateStr);
  const centerIndexByWorkerIndex = new Map<number, number>();
  for (const slot of daySlots) {
    if (!centerIndexByWorkerIndex.has(slot.workerIndex)) {
      centerIndexByWorkerIndex.set(slot.workerIndex, slot.centerIndex);
    }
  }

  const workers = rawWorkers as RawWorkerRow[];
  const treatments = rawTreatments as RawTreatmentRow[];
  const processes = rawProcesses as RawProcessRow[];
  const bookings = rawBookings as RawBookingRow[];

  const treatmentTitleById = new Map<string, string>();
  for (const trt of treatments) {
    if (typeof trt.id === "string" && typeof trt.title === "string") {
      treatmentTitleById.set(trt.id, trt.title);
    }
  }

  const matchedClients = await fetchClientsForBookings(db, bookings);
  const clientById = new Map<string, DesktopClientSummary>();
  const clientByEmail = new Map<string, DesktopClientSummary>();
  for (const client of matchedClients) {
    clientById.set(client.id, client);
    if (client.email) clientByEmail.set(client.email.toLowerCase(), client);
  }

  const resultBookings: DesktopTodayBooking[] = [];

  for (const raw of bookings) {
    const id = asIdString(raw._id);
    const start = typeof raw.start === "number" ? raw.start : Number.NaN;
    const end = typeof raw.end === "number" ? raw.end : Number.NaN;
    const rawProcessId = typeof raw.processId === "number" ? raw.processId : 98;
    if (!id || !Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end < nowMs) continue;
    if (IGNORED_CLIENT_BOOKING_PROCESS_IDS.has(rawProcessId)) continue;

    const workerId = asCleanString(raw.workerId);
    const worker = workers.find((w) => w.id === workerId);
    const workerIndex = typeof worker?.index === "number" ? worker.index : -1;
    const workerLabel = asCleanString(worker?.label);

    const centerIndex = centerIndexByWorkerIndex.get(workerIndex) ?? -1;
    const center = allCenters.find((c) => c.index === centerIndex);
    if (!center || !visibleCenterIds.has(center.id)) continue;

    const treatmentIds = Array.isArray(raw.treatments)
      ? raw.treatments.filter((t): t is string => typeof t === "string")
      : [];
    const clientIdStr = asCleanString(raw.clientId);
    const emailStr = asCleanString(raw.email).toLowerCase();
    const client =
      (clientIdStr ? clientById.get(clientIdStr) : undefined) ??
      (emailStr ? clientByEmail.get(emailStr) : undefined) ??
      null;

    const startParts = getMadridDateParts(start);
    const endParts = getMadridDateParts(end);

    resultBookings.push({
      id,
      start,
      end,
      timeLabel: startParts.timeLabel,
      endTimeLabel: endParts.timeLabel,
      processId: resolveEventProcessId(treatmentIds, rawProcessId, treatments, processes),
      workerId,
      workerLabel,
      centerId: center.id,
      centerLabel: center.label,
      centerColor: center.color,
      clientId: client ? client.id : null,
      clientName: client?.name ?? "",
      clientSurname: client?.surname ?? "",
      clientTel: client?.tel ?? "",
      description: resolveEventDescription(
        {
          treatmentIds,
          summary: asCleanString(raw.summary),
          label: asCleanString(raw.label),
          processId: rawProcessId,
        },
        treatmentTitleById,
        processes,
      ),
      hasBlockedWith: Boolean(raw.blockedWith),
    });
  }

  resultBookings.sort((a, b) => {
    if (a.start === b.start) {
      return a.end - a.start - (b.end - b.start);
    }
    return a.start - b.start;
  });

  return desktopTodayBookingsResponseSchema.parse({
    centers: visibleCenters.map((c) => ({
      id: c.id,
      index: c.index,
      label: c.label,
      color: c.color,
    })),
    bookings: resultBookings,
  });
}
