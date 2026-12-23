import {
  calendarDocSchema,
  centerDocSchema,
  type CalendarDoc,
  type CustomerBookingSummary,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { getMadridDateParts, resolveDayCalendarSlots } from "../booking.js";
import { cleanOptionalString } from "./customerIdentifiers.js";

export interface BookingDisplayContext {
  treatmentTitleById?: ReadonlyMap<string, string>;
  processTreatmentsById?: ReadonlyMap<number, readonly string[]>;
  workerById?: ReadonlyMap<string, { label: string; index: number }>;
  centerLabelByIndex?: ReadonlyMap<number, string>;
  calendars?: readonly CalendarDoc[];
}

async function safeFetchCollection<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

async function fetchBookingLookupCollections(db: Db) {
  return Promise.all([
    safeFetchCollection(
      () =>
        db
          .collection("treatments")
          .find({ deleted: { $ne: true } }, { projection: { id: 1, title: 1, translations: 1 } })
          .toArray(),
      [],
    ),
    safeFetchCollection(
      () =>
        db
          .collection("processes")
          .find({ deleted: { $ne: true } }, { projection: { processId: 1, treatments: 1 } })
          .toArray(),
      [],
    ),
    safeFetchCollection(
      () =>
        db
          .collection("workers")
          .find({ deleted: { $ne: true } }, { projection: { id: 1, index: 1, label: 1 } })
          .toArray(),
      [],
    ),
    safeFetchCollection(
      () => db.collection("centers").find({ closed: false, physical: true }).toArray(),
      [],
    ),
    safeFetchCollection(() => db.collection("calendars").find({}).sort({ from: -1 }).toArray(), []),
  ]);
}

function extractEnglishTranslationTitle(translations: unknown): string {
  if (!translations || typeof translations !== "object" || !("en" in translations)) {
    return "";
  }
  const enEntry = (translations as { en?: unknown }).en;
  if (!enEntry || typeof enEntry !== "object") return "";
  const enTitle = (enEntry as { title?: unknown }).title;
  return typeof enTitle === "string" ? enTitle.trim() : "";
}

function extractLocalizedTreatmentTitle(
  raw: Document,
  preferredLocale?: "es" | "en" | null,
): string {
  const enTitle = preferredLocale === "en" ? extractEnglishTranslationTitle(raw.translations) : "";
  if (enTitle) return enTitle;
  return typeof raw.title === "string" ? raw.title.trim() : "";
}

function indexTreatmentTitles(
  rawTreatments: readonly Document[],
  preferredLocale?: "es" | "en" | null,
): Map<string, string> {
  const treatmentTitleById = new Map<string, string>();
  for (const raw of rawTreatments) {
    const id = typeof raw.id === "string" ? raw.id : "";
    if (!id) continue;
    const title = extractLocalizedTreatmentTitle(raw, preferredLocale);
    if (title) treatmentTitleById.set(id, title);
  }
  return treatmentTitleById;
}

function indexTreatmentBundles(rawBundles: readonly Document[]): Map<number, readonly string[]> {
  const treatmentsByBundleId = new Map<number, readonly string[]>();
  for (const raw of rawBundles) {
    if (typeof raw.processId === "number" && Array.isArray(raw.treatments)) {
      treatmentsByBundleId.set(
        raw.processId,
        raw.treatments.filter((t): t is string => typeof t === "string"),
      );
    }
  }
  return treatmentsByBundleId;
}

function indexWorkersById(
  rawWorkers: readonly Document[],
): Map<string, { label: string; index: number }> {
  const workerById = new Map<string, { label: string; index: number }>();
  for (const raw of rawWorkers) {
    if (typeof raw.id === "string" && typeof raw.label === "string") {
      workerById.set(raw.id, {
        label: raw.label.trim(),
        index: typeof raw.index === "number" ? raw.index : -1,
      });
    }
  }
  return workerById;
}

function indexCenterLabels(rawCenters: readonly Document[]): Map<number, string> {
  const centerLabelByIndex = new Map<number, string>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) {
      centerLabelByIndex.set(parsed.data.index, parsed.data.label);
    } else if (typeof raw.index === "number" && typeof raw.label === "string") {
      centerLabelByIndex.set(raw.index, raw.label);
    }
  }
  return centerLabelByIndex;
}

function parseValidCalendars(rawCalendars: readonly Document[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  return calendars;
}

export async function loadBookingDisplayContext(
  db: Db,
  bookingDocs: readonly Document[],
  preferredLocale?: "es" | "en" | null,
): Promise<BookingDisplayContext> {
  if (bookingDocs.length === 0) return {};

  const [rawTreatments, rawBundles, rawWorkers, rawCenters, rawCalendars] =
    await fetchBookingLookupCollections(db);

  return {
    treatmentTitleById: indexTreatmentTitles(rawTreatments, preferredLocale),
    processTreatmentsById: indexTreatmentBundles(rawBundles),
    workerById: indexWorkersById(rawWorkers),
    centerLabelByIndex: indexCenterLabels(rawCenters),
    calendars: parseValidCalendars(rawCalendars),
  };
}

function resolveBookingDurationMinutes(doc: Document): number {
  const start = typeof doc.start === "number" ? doc.start : 0;
  const end = typeof doc.end === "number" ? doc.end : 0;
  if (start > 0 && end > start) {
    return Math.round((end - start) / 60_000);
  }
  if (typeof doc.duration === "number" && Number.isFinite(doc.duration) && doc.duration > 0) {
    // Legacy bookings persist `duration` in hours (e.g. 0.25 = 15 min, 1 = 60 min).
    return Math.round(doc.duration * 60);
  }
  return 0;
}

function resolveBookingWorkerName(
  doc: Document,
  workerId: string,
  ctx: BookingDisplayContext,
): string | null {
  if (doc.worker && typeof doc.worker === "object" && "label" in doc.worker) {
    const embeddedLabel = cleanOptionalString((doc.worker as { label?: unknown }).label);
    if (embeddedLabel) return embeddedLabel;
  }
  if (!workerId) return null;
  return cleanOptionalString(ctx.workerById?.get(workerId)?.label);
}

function resolveBookingWorkerIndex(
  doc: Document,
  workerId: string,
  ctx: BookingDisplayContext,
): number | undefined {
  if (doc.worker && typeof doc.worker === "object") {
    const embeddedIndex = (doc.worker as { index?: unknown }).index;
    if (typeof embeddedIndex === "number") return embeddedIndex;
  }
  return ctx.workerById?.get(workerId)?.index;
}

function resolveBookingTreatmentTitles(
  doc: Document,
  rawTreatments: readonly string[],
  ctx: BookingDisplayContext,
): string[] {
  const rawProcessId = typeof doc.processId === "number" ? doc.processId : undefined;
  let effectiveTreatmentIds = rawTreatments;
  if (effectiveTreatmentIds.length === 0 && rawProcessId !== undefined) {
    effectiveTreatmentIds = ctx.processTreatmentsById?.get(rawProcessId) ?? [];
  }
  return effectiveTreatmentIds
    .map((trId) => ctx.treatmentTitleById?.get(trId))
    .filter((title): title is string => Boolean(title));
}

function resolveBookingSummary(params: {
  rawSummary: string;
  rawLabel: string | null;
  source: "client" | "admin" | null;
  treatmentTitles: readonly string[];
}): string {
  // For studio-created bookings (`source === "admin"`), `doc.summary` holds internal staff notes
  // and `doc.label` holds optional client notes; customers should see resolved treatment titles.
  if (params.treatmentTitles.length > 0 && (params.source === "admin" || !params.rawSummary)) {
    return params.treatmentTitles.join(", ");
  }
  if (params.source === "admin" && !params.rawSummary && params.rawLabel) {
    return params.rawLabel;
  }
  return params.rawSummary;
}

function resolveBookingCenterLabel(params: {
  doc: Document;
  start: number;
  workerId: string;
  source: "client" | "admin" | null;
  rawLabel: string | null;
  ctx: BookingDisplayContext;
}): string | null {
  const initialLabel = params.source === "admin" ? null : params.rawLabel;
  if (initialLabel) return initialLabel;
  if (params.start <= 0 || !params.workerId) return null;
  if (!params.ctx.calendars || !params.ctx.centerLabelByIndex) return null;

  const workerIndex = resolveBookingWorkerIndex(params.doc, params.workerId, params.ctx);
  if (workerIndex === undefined || workerIndex < 0) return null;

  const dateStr = getMadridDateParts(params.start).dateStr;
  const slots = resolveDayCalendarSlots(params.ctx.calendars, dateStr);
  const slot = slots.find((s) => s.workerIndex === workerIndex);
  if (!slot) return null;

  return params.ctx.centerLabelByIndex.get(slot.centerIndex) ?? null;
}

export function mapBookingDoc(
  doc: Document,
  ctx: BookingDisplayContext = {},
): CustomerBookingSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  const workerId = typeof doc.workerId === "string" ? doc.workerId.trim() : "";
  const start = typeof doc.start === "number" ? doc.start : 0;
  const end = typeof doc.end === "number" ? doc.end : 0;
  const source = doc.source === "client" || doc.source === "admin" ? doc.source : null;
  const rawTreatments = Array.isArray(doc.treatments)
    ? doc.treatments.filter((item): item is string => typeof item === "string")
    : [];
  const rawSummary = typeof doc.summary === "string" ? doc.summary.trim() : "";
  const rawLabel = cleanOptionalString(doc.label);
  const treatmentTitles = resolveBookingTreatmentTitles(doc, rawTreatments, ctx);

  return {
    id,
    summary: resolveBookingSummary({ rawSummary, rawLabel, source, treatmentTitles }),
    start,
    end,
    duration: resolveBookingDurationMinutes(doc),
    treatments: rawTreatments,
    workerName: resolveBookingWorkerName(doc, workerId, ctx),
    centerLabel: resolveBookingCenterLabel({ doc, start, workerId, source, rawLabel, ctx }),
    source,
  };
}
