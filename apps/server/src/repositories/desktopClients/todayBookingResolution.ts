import type { CenterDoc, DesktopClientSummary, DesktopTodayBooking } from "@in-and-out/domain";
import { getMadridDateParts } from "../booking.js";
import { asCleanString, asIdString } from "./clientRecordParsing.js";

const IGNORED_CLIENT_BOOKING_PROCESS_IDS = new Set([96, 99, 100, 101, 102]);
const FALLBACK_BOOKING_PROCESS_ID = 98;
const RECENTLY_FINISHED_WINDOW_MS = 15 * 60 * 1000;

export interface RawWorkerRow {
  id?: unknown;
  index?: unknown;
  label?: unknown;
}

export interface RawTreatmentRow {
  id?: unknown;
  title?: unknown;
  equipments?: unknown;
  needRoom?: unknown;
}

export interface RawBookingCategoryRow {
  processId?: unknown;
  treatments?: unknown;
}

export interface RawBookingRow {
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

export interface TodayBookingMappingContext {
  nowMs: number;
  allCenters: readonly CenterDoc[];
  visibleCenterIds: ReadonlySet<string>;
  centerIndexByWorkerIndex: ReadonlyMap<number, number>;
  workers: readonly RawWorkerRow[];
  treatments: readonly RawTreatmentRow[];
  categories: readonly RawBookingCategoryRow[];
  treatmentTitleById: ReadonlyMap<string, string>;
  clientById: ReadonlyMap<string, DesktopClientSummary>;
  clientByEmail: ReadonlyMap<string, DesktopClientSummary>;
}

function extractStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function resolveCandidateTreatmentIds(
  treatmentIds: readonly string[],
  rawProcessId: number,
  categories: readonly RawBookingCategoryRow[],
): readonly string[] {
  if (treatmentIds.length > 0) return treatmentIds;
  const matchedCategory = categories.find((cat) => cat.processId === rawProcessId);
  return extractStringList(matchedCategory?.treatments);
}

function findCategoryIdForTreatmentIds(
  treatmentIdSet: ReadonlySet<string>,
  categories: readonly RawBookingCategoryRow[],
): number | null {
  const matched = categories.find(
    (cat) =>
      Array.isArray(cat.treatments) &&
      cat.treatments.some((t) => typeof t === "string" && treatmentIdSet.has(t)),
  );
  return typeof matched?.processId === "number" ? matched.processId : null;
}

function findFirstEquipmentId(
  treatmentIds: readonly string[],
  treatments: readonly RawTreatmentRow[],
): string | null {
  for (const id of treatmentIds) {
    const treatment = treatments.find((t) => t.id === id);
    const firstEquipment = extractStringList(treatment?.equipments).find(Boolean);
    if (firstEquipment) return firstEquipment;
  }
  return null;
}

export function resolveEventProcessId(params: {
  treatmentIds: readonly string[];
  rawProcessId: number;
  treatments: readonly RawTreatmentRow[];
  categories: readonly RawBookingCategoryRow[];
}): number {
  const { treatmentIds, rawProcessId, treatments, categories } = params;
  const candidateIds = resolveCandidateTreatmentIds(treatmentIds, rawProcessId, categories);
  const directId = findCategoryIdForTreatmentIds(new Set(candidateIds), categories);
  if (directId !== null) return directId;

  const firstEquipment = findFirstEquipmentId(candidateIds, treatments);
  if (!firstEquipment) return rawProcessId || FALLBACK_BOOKING_PROCESS_ID;

  const equipmentTreatmentIds = new Set(
    treatments
      .filter((t) => Array.isArray(t.equipments) && t.equipments.includes(firstEquipment))
      .map((t) => t.id)
      .filter((id): id is string => typeof id === "string"),
  );

  return (
    findCategoryIdForTreatmentIds(equipmentTreatmentIds, categories) ??
    (rawProcessId || FALLBACK_BOOKING_PROCESS_ID)
  );
}

function joinTreatmentTitles(
  treatmentIds: readonly string[],
  treatmentTitleById: ReadonlyMap<string, string>,
): string | null {
  const titles = treatmentIds
    .map((id) => treatmentTitleById.get(id))
    .filter((title): title is string => Boolean(title));
  return titles.length > 0 ? titles.join(", ") : null;
}

export function resolveEventDescription(
  booking: {
    treatmentIds: readonly string[];
    summary: string;
    label: string;
    processId: number;
  },
  treatmentTitleById: ReadonlyMap<string, string>,
  categories: readonly RawBookingCategoryRow[],
): string {
  if (booking.treatmentIds.length === 0) {
    if (booking.summary) return booking.summary;
    if (booking.label) return booking.label;
  } else {
    const directTitles = joinTreatmentTitles(booking.treatmentIds, treatmentTitleById);
    if (directTitles) return directTitles;
  }

  const matchedCategory = categories.find((cat) => cat.processId === booking.processId);
  const categoryTreatmentIds = extractStringList(matchedCategory?.treatments);
  return joinTreatmentTitles(categoryTreatmentIds, treatmentTitleById) ?? "Sin descripcion";
}

function parseActiveBookingTiming(
  raw: RawBookingRow,
  nowMs: number,
): { id: string; start: number; end: number; rawProcessId: number } | null {
  const id = asIdString(raw._id);
  const start = typeof raw.start === "number" ? raw.start : Number.NaN;
  const end = typeof raw.end === "number" ? raw.end : Number.NaN;
  const rawProcessId =
    typeof raw.processId === "number" ? raw.processId : FALLBACK_BOOKING_PROCESS_ID;

  if (!id || !Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (end < nowMs - RECENTLY_FINISHED_WINDOW_MS) return null;
  if (IGNORED_CLIENT_BOOKING_PROCESS_IDS.has(rawProcessId)) return null;

  return { id, start, end, rawProcessId };
}

function resolveBookingWorkerAndCenter(
  raw: RawBookingRow,
  context: TodayBookingMappingContext,
): { workerId: string; workerLabel: string; center: CenterDoc } | null {
  const workerId = asCleanString(raw.workerId);
  const worker = context.workers.find((w) => w.id === workerId);
  const workerIndex = typeof worker?.index === "number" ? worker.index : -1;
  const workerLabel = asCleanString(worker?.label);

  const centerIndex = context.centerIndexByWorkerIndex.get(workerIndex) ?? -1;
  const center = context.allCenters.find((c) => c.index === centerIndex);
  if (!center || !context.visibleCenterIds.has(center.id)) return null;

  return { workerId, workerLabel, center };
}

function resolveBookingClient(
  raw: RawBookingRow,
  clientById: ReadonlyMap<string, DesktopClientSummary>,
  clientByEmail: ReadonlyMap<string, DesktopClientSummary>,
): DesktopClientSummary | null {
  const clientIdStr = asIdString(raw.clientId).trim();
  if (clientIdStr) {
    const byId = clientById.get(clientIdStr);
    if (byId) return byId;
  }
  const emailStr = asCleanString(raw.email).toLowerCase();
  return emailStr ? (clientByEmail.get(emailStr) ?? null) : null;
}

function resolveBookingUsesRoom(params: {
  treatmentIds: readonly string[];
  rawProcessId: number;
  treatments: readonly RawTreatmentRow[];
  categories: readonly RawBookingCategoryRow[];
}): boolean {
  const candidateIds = resolveCandidateTreatmentIds(
    params.treatmentIds,
    params.rawProcessId,
    params.categories,
  );
  return candidateIds.some((id) => params.treatments.find((t) => t.id === id)?.needRoom === true);
}

export function buildDesktopTodayBooking(
  raw: RawBookingRow,
  context: TodayBookingMappingContext,
): DesktopTodayBooking | null {
  const timing = parseActiveBookingTiming(raw, context.nowMs);
  if (!timing) return null;

  const assignment = resolveBookingWorkerAndCenter(raw, context);
  if (!assignment) return null;

  const treatmentIds = extractStringList(raw.treatments);
  const client = resolveBookingClient(raw, context.clientById, context.clientByEmail);
  const usesRoom = resolveBookingUsesRoom({
    treatmentIds,
    rawProcessId: timing.rawProcessId,
    treatments: context.treatments,
    categories: context.categories,
  });

  return {
    id: timing.id,
    start: timing.start,
    end: timing.end,
    timeLabel: getMadridDateParts(timing.start).timeLabel,
    endTimeLabel: getMadridDateParts(timing.end).timeLabel,
    processId: resolveEventProcessId({
      treatmentIds,
      rawProcessId: timing.rawProcessId,
      treatments: context.treatments,
      categories: context.categories,
    }),
    workerId: assignment.workerId,
    workerLabel: assignment.workerLabel,
    centerId: assignment.center.id,
    centerLabel: assignment.center.label,
    centerColor: assignment.center.color,
    clientId: client ? client.id : null,
    clientName: client?.name ?? "",
    clientSurname: client?.surname ?? "",
    clientTel: client?.tel ?? "",
    description: resolveEventDescription(
      {
        treatmentIds,
        summary: asCleanString(raw.summary),
        label: asCleanString(raw.label),
        processId: timing.rawProcessId,
      },
      context.treatmentTitleById,
      context.categories,
    ),
    hasBlockedWith: Boolean(raw.blockedWith),
    usesRoom,
    treatments: treatmentIds,
  };
}

export function compareTodayBookings(a: DesktopTodayBooking, b: DesktopTodayBooking): number {
  if (a.start === b.start) {
    return a.end - a.start - (b.end - b.start);
  }
  return a.start - b.start;
}
