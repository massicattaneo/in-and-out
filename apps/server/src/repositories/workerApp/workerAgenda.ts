import {
  bookingDocSchema,
  getMadridDateStartEndMs,
  workerAgendaOutputSchema,
  type BookingDoc,
  type WorkerAgendaAppointment,
  type WorkerAgendaOutput,
  type WorkerDoc,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { abbreviateClientName, stripClientContactInfo } from "./contactRedaction.js";
import {
  asIdString,
  formatMadridTime,
  isClientAppointment,
  parseCalendars,
  parseCentersByIndex,
  parseClosures,
  resolveWorkerDayStatus,
} from "./scheduleDocuments.js";

interface ClientDisplayNameLookup {
  byId: Map<string, string>;
  byEmail: Map<string, string>;
}

function buildTreatmentTitleMap(rawTreatments: readonly unknown[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of rawTreatments) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    if (typeof rec.id !== "string" || !rec.id) continue;
    const title = typeof rec.title === "string" && rec.title ? rec.title : rec.id;
    map.set(rec.id, title);
  }
  return map;
}

function parseSortedBookings(rawBookings: readonly unknown[]): BookingDoc[] {
  const bookings: BookingDoc[] = [];
  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (parsed.success) bookings.push(parsed.data);
  }
  return bookings.sort((a, b) => a.start - b.start);
}

function buildClientLookupFilters(bookings: readonly BookingDoc[]): Array<Record<string, unknown>> {
  const clientObjectIds: ObjectId[] = [];
  const clientStringIds = new Set<string>();
  const clientEmails = new Set<string>();

  for (const booking of bookings) {
    const cid = booking.clientId.trim();
    if (cid) {
      clientStringIds.add(cid);
      if (ObjectId.isValid(cid)) clientObjectIds.push(new ObjectId(cid));
    }
    const email = booking.email.trim().toLowerCase();
    if (email) clientEmails.add(email);
  }

  const orFilters: Array<Record<string, unknown>> = [];
  if (clientObjectIds.length > 0) orFilters.push({ _id: { $in: clientObjectIds } });
  if (clientStringIds.size > 0) orFilters.push({ _id: { $in: Array.from(clientStringIds) } });
  if (clientEmails.size > 0) orFilters.push({ email: { $in: Array.from(clientEmails) } });
  return orFilters;
}

async function loadClientDisplayNames(
  db: Db,
  bookings: readonly BookingDoc[],
): Promise<ClientDisplayNameLookup> {
  const byId = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const orFilters = buildClientLookupFilters(bookings);
  if (orFilters.length === 0) return { byId, byEmail };

  const clientRows = await db
    .collection("users")
    .find(
      { deleted: { $ne: true }, isSmartInactive: { $ne: true }, $or: orFilters },
      { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
    )
    .toArray();

  for (const raw of clientRows) {
    const row = raw as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const surname = typeof row.surname === "string" ? row.surname.trim() : "";
    const displayName = abbreviateClientName(name, surname);
    if (!displayName) continue;
    const id = asIdString(row._id);
    if (id) byId.set(id, displayName);
    const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
    if (email) byEmail.set(email, displayName);
  }

  return { byId, byEmail };
}

function computeBookingDurationMinutes(booking: BookingDoc): number {
  if (booking.end > booking.start) {
    return Math.max(0, Math.round((booking.end - booking.start) / 60_000));
  }
  return Math.max(0, Math.round(booking.duration * 60));
}

function resolveAppointmentClientName(params: {
  booking: BookingDoc;
  clientAppointment: boolean;
  clientNames: ClientDisplayNameLookup;
}): string {
  const { booking, clientAppointment, clientNames } = params;
  const cid = booking.clientId.trim();
  const email = booking.email.trim().toLowerCase();
  const matchedClientName =
    (cid ? clientNames.byId.get(cid) : undefined) ??
    (email ? clientNames.byEmail.get(email) : undefined) ??
    "";
  const fallbackName = clientAppointment
    ? abbreviateClientName(booking.summary)
    : stripClientContactInfo(booking.summary);
  return matchedClientName || fallbackName || (clientAppointment ? "Clienta" : "Bloqueo");
}

function mapBookingToAgendaAppointment(params: {
  booking: BookingDoc;
  clientNames: ClientDisplayNameLookup;
  treatmentTitleById: Map<string, string>;
}): WorkerAgendaAppointment {
  const { booking, clientNames, treatmentTitleById } = params;
  const clientAppointment = isClientAppointment(booking);

  return {
    id: booking._id,
    start: booking.start,
    end: booking.end,
    startLabel: formatMadridTime(booking.start),
    endLabel: formatMadridTime(booking.end),
    durationMinutes: computeBookingDurationMinutes(booking),
    clientDisplayName: resolveAppointmentClientName({ booking, clientAppointment, clientNames }),
    label: stripClientContactInfo(booking.label),
    treatments: booking.treatments.map((tid) => treatmentTitleById.get(tid) ?? tid),
    isBlock: !clientAppointment,
    source: booking.source === "admin" ? "admin" : "client",
  };
}

/** Returns the read-only daily agenda for the authenticated worker on a given `Europe/Madrid` date (`YYYY-MM-DD`). */
export async function getWorkerAgenda(
  db: Db,
  worker: WorkerDoc,
  dateStr: string,
): Promise<WorkerAgendaOutput> {
  const { startMs, endMs } = getMadridDateStartEndMs(dateStr);
  const workerBookingIds = Array.from(new Set([worker.id, worker._id]));

  const [rawCalendars, rawClosures, rawCenters, rawTreatments, rawBookings] = await Promise.all([
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({}, { projection: { id: 1, title: 1 } })
      .toArray(),
    db
      .collection("bookings")
      .find({
        workerId: { $in: workerBookingIds },
        start: { $lte: endMs },
        end: { $gte: startMs },
      })
      .sort({ start: 1 })
      .toArray(),
  ]);

  const daySchedule = resolveWorkerDayStatus({
    calendars: parseCalendars(rawCalendars),
    closures: parseClosures(rawClosures),
    centersByIndex: parseCentersByIndex(rawCenters),
    workerIndex: worker.index,
    dateStr,
  });

  const treatmentTitleById = buildTreatmentTitleMap(rawTreatments);
  const bookings = parseSortedBookings(rawBookings);
  const clientNames = await loadClientDisplayNames(db, bookings);
  const appointments = bookings.map((booking) =>
    mapBookingToAgendaAppointment({ booking, clientNames, treatmentTitleById }),
  );

  return workerAgendaOutputSchema.parse({
    date: dateStr,
    dayStatus: daySchedule.dayStatus,
    center: daySchedule.center,
    slots: daySchedule.slots,
    closureDescription: daySchedule.closureDescription,
    appointments,
  });
}
