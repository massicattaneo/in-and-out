import {
  calendarDocSchema,
  closureDocSchema,
  workerDocSchema,
  type DesktopBookingCreateInput,
  type DesktopBookingTreatment,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { buildBookingConfirmationEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import { getMadridDateParts } from "../booking.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { parseCollectionDocs, type ClientLookups } from "./bookingNormalization.js";
import { resolveAdminDaySchedule } from "./daySchedule.js";

export interface BookingConfirmationEmailParams {
  db: Db;
  mailer: AuthMailer;
  bookingId: string;
  input: DesktopBookingCreateInput;
  normalizedEmail: string;
  matchedCenterIndex: number;
  clientLookups: ClientLookups;
  treatments: readonly DesktopBookingTreatment[];
}

async function resolveBookingCenter(
  db: Db,
  params: { workerId: string; start: number; matchedCenterIndex: number },
) {
  const [centers, rawWorkers, rawCalendars, rawClosures] = await Promise.all([
    fetchActivePhysicalCenters(db),
    db
      .collection("workers")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("closures").find({}).toArray(),
  ]);

  let centerIndex = params.matchedCenterIndex;
  if (centerIndex < 0) {
    const workers = parseCollectionDocs(rawWorkers, (doc) => workerDocSchema.parse(doc));
    const worker = workers.find((item) => item.id === params.workerId);
    if (worker) {
      const dateStr = getMadridDateParts(params.start).dateStr;
      const calendars = parseCollectionDocs(rawCalendars, (doc) => calendarDocSchema.parse(doc));
      const closures = parseCollectionDocs(rawClosures, (doc) => closureDocSchema.parse(doc));
      const { dayShifts } = resolveAdminDaySchedule(calendars, closures, centers, dateStr);
      centerIndex =
        dayShifts.find((shift) => shift.workerIndex === worker.index)?.centerIndex ?? -1;
    }
  }

  return centers.find((center) => center.index === centerIndex) ?? centers[0] ?? null;
}

function resolveRecipientContact(
  clientId: string,
  normalizedEmail: string,
  clientLookups: ClientLookups,
): { recipientEmail: string; clientName: string } | null {
  const cleanClientId = clientId.trim();
  const matchedClient =
    (cleanClientId ? clientLookups.byId.get(cleanClientId) : undefined) ??
    (normalizedEmail ? clientLookups.byEmail.get(normalizedEmail) : undefined);
  const recipientEmail = matchedClient?.email || normalizedEmail;
  if (!recipientEmail) return null;

  const fullName = [matchedClient?.name, matchedClient?.surname].filter(Boolean).join(" ").trim();
  return {
    recipientEmail,
    clientName: fullName || recipientEmail,
  };
}

export async function dispatchBookingConfirmationEmail(
  params: BookingConfirmationEmailParams,
): Promise<void> {
  const recipient = resolveRecipientContact(
    params.input.clientId,
    params.normalizedEmail,
    params.clientLookups,
  );
  if (!recipient) return;

  const center = await resolveBookingCenter(params.db, {
    workerId: params.input.workerId,
    start: params.input.start,
    matchedCenterIndex: params.matchedCenterIndex,
  });
  if (!center) return;

  const treatmentTitles = params.input.treatments
    .map((tid) => params.treatments.find((item) => item.id === tid)?.title)
    .filter((title): title is string => Boolean(title));
  const summaryText =
    treatmentTitles.join(", ") || params.input.summary || "Cita en In&Out Belleza";
  const startParts = getMadridDateParts(params.input.start);
  const endParts = getMadridDateParts(params.input.end);

  const payload = buildBookingConfirmationEmailMessage({
    bookingId: params.bookingId,
    email: recipient.recipientEmail,
    clientName: recipient.clientName,
    summary: summaryText,
    centerLabel: center.label,
    centerAddress: center.address,
    startMs: params.input.start,
    endMs: params.input.end,
    timeLabel: startParts.timeLabel,
    endTimeLabel: endParts.timeLabel,
    locale: "es",
  });
  await params.mailer.sendEmail(payload).catch(() => {});
}
