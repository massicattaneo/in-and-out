import {
  adminMadridHourToUtcMs,
  adminUtcMsToMadridDecimalHour,
  type DesktopBookingEvent,
  type DesktopBookingsDayResponse,
  type DesktopClientSummary,
} from "@in-and-out/domain";
import { NEW_EVENT_ID } from "../appointmentUtils";
import { getMadridDateTimeParts, getTodayMadridDateStr, isValidDateStr } from "../cashDateUtils";

export interface AppointmentSearchParams {
  date?: string | string[];
  start?: string | string[];
  end?: string | string[];
  duration?: string | string[];
  processId?: string | string[];
  summary?: string | string[];
  q?: string | string[];
}

export interface BuildNewAppointmentDraftParams {
  dateStr: string;
  workerId: string;
  searchParams: AppointmentSearchParams;
}

export interface ApplyAppointmentRangeParams {
  booking: DesktopBookingEvent;
  dateStr: string;
  startHour: number;
  endHour: number;
}

const MS_PER_HOUR = 60 * 60 * 1000;
const MIN_DURATION_HOURS = 0.25;
const DEFAULT_START_HOUR = 10;
const DEFAULT_DURATION_HOURS = 0.5;
const DEFAULT_PROCESS_ID = 98;
const DEFAULT_SHIFT_COLOR = "#cdfaff88";

function foldAccents(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function readFirstSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePositiveNumberParam(value: string | string[] | undefined): number | undefined {
  const parsed = Number(readFirstSearchParam(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function resolveInitialAppointmentDate(searchParams: AppointmentSearchParams): string {
  const rawDate = readFirstSearchParam(searchParams.date);
  if (isValidDateStr(rawDate)) return rawDate;
  const rawStart = parsePositiveNumberParam(searchParams.start);
  if (rawStart !== undefined) {
    return getMadridDateTimeParts(rawStart).dateStr;
  }
  return getTodayMadridDateStr();
}

export function buildNewAppointmentDraft(
  params: BuildNewAppointmentDraftParams,
): DesktopBookingEvent {
  const rawStart = parsePositiveNumberParam(params.searchParams.start);
  const rawEnd = parsePositiveNumberParam(params.searchParams.end);
  const rawDuration = parsePositiveNumberParam(params.searchParams.duration);
  const rawProcessId = parsePositiveNumberParam(params.searchParams.processId);
  const rawSummary = readFirstSearchParam(params.searchParams.summary);

  const startMs = rawStart ?? adminMadridHourToUtcMs(params.dateStr, DEFAULT_START_HOUR);
  const duration = rawDuration ?? DEFAULT_DURATION_HOURS;
  const endMs =
    rawEnd !== undefined && rawEnd > startMs
      ? rawEnd
      : startMs + Math.round(duration * MS_PER_HOUR);
  const processId = rawProcessId ?? DEFAULT_PROCESS_ID;

  return {
    id: NEW_EVENT_ID,
    workerId: params.workerId,
    summary: rawSummary ?? "",
    start: startMs,
    end: endMs,
    duration,
    label: "",
    processId,
    resolvedProcessId: processId,
    clientId: "",
    clientName: "",
    clientSurname: "",
    clientTel: "",
    clientEmail: "",
    treatments: [],
    email: "",
    blockedWith: "",
    reminderSent: "none",
    created: Date.now(),
    source: "admin",
  };
}

export function shiftAppointmentToDate(
  booking: DesktopBookingEvent,
  nextDate: string,
): DesktopBookingEvent {
  const startDecimalHour = adminUtcMsToMadridDecimalHour(booking.start);
  const nextStart = adminMadridHourToUtcMs(nextDate, startDecimalHour);
  const nextEnd = nextStart + Math.round(booking.duration * MS_PER_HOUR);
  return { ...booking, start: nextStart, end: nextEnd };
}

export function adjustAppointmentDuration(
  booking: DesktopBookingEvent,
  deltaHours: number,
): DesktopBookingEvent {
  const rawNext = booking.duration + deltaHours;
  const nextDuration = deltaHours < 0 ? Math.max(MIN_DURATION_HOURS, rawNext) : rawNext;
  return applyAppointmentDuration(booking, nextDuration);
}

export function applyAppointmentDuration(
  booking: DesktopBookingEvent,
  durationHours: number,
): DesktopBookingEvent {
  return {
    ...booking,
    duration: durationHours,
    end: booking.start + Math.round(durationHours * MS_PER_HOUR),
  };
}

export function applyAppointmentRange(params: ApplyAppointmentRangeParams): DesktopBookingEvent {
  const nextStart = adminMadridHourToUtcMs(params.dateStr, params.startHour);
  const draggedDuration = Math.max(MIN_DURATION_HOURS, params.endHour - params.startHour);
  const nextDuration =
    draggedDuration > MIN_DURATION_HOURS ? draggedDuration : params.booking.duration;
  const nextEnd = nextStart + Math.round(nextDuration * MS_PER_HOUR);
  return {
    ...params.booking,
    start: nextStart,
    end: nextEnd,
    duration: nextDuration,
  };
}

export function assignAppointmentClient(
  booking: DesktopBookingEvent,
  client: DesktopClientSummary,
): DesktopBookingEvent {
  return {
    ...booking,
    clientId: client.id,
    clientName: client.name,
    clientSurname: client.surname,
    clientTel: client.tel,
    clientEmail: client.email,
    email: client.email,
  };
}

export function clearAppointmentClient(booking: DesktopBookingEvent): DesktopBookingEvent {
  return {
    ...booking,
    clientId: "",
    clientName: "",
    clientSurname: "",
    clientTel: "",
    clientEmail: "",
    email: "",
  };
}

export function filterAndSortTreatments(
  treatments: DesktopBookingsDayResponse["treatments"],
  query: string,
): DesktopBookingsDayResponse["treatments"] {
  const words = foldAccents(query)
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 1);
  const matched = treatments.filter((treatment) => {
    if (words.length === 0) return true;
    const haystack = foldAccents(`${treatment.type} ${treatment.title}`);
    return words.some((word) => haystack.includes(word));
  });
  return [...matched].sort((left, right) => left.title.localeCompare(right.title, "es"));
}

export function resolveWorkerShiftColor(
  daySchedule: DesktopBookingsDayResponse,
  worker: DesktopBookingsDayResponse["workers"][number] | null,
): string {
  if (!worker) return DEFAULT_SHIFT_COLOR;
  const shift = daySchedule.dayShifts.find((entry) => entry.workerIndex === worker.index);
  if (!shift) return DEFAULT_SHIFT_COLOR;
  const center = daySchedule.centers.find((entry) => entry.index === shift.centerIndex);
  return center ? `${center.color}88` : DEFAULT_SHIFT_COLOR;
}

export function isShortcutSuppressed(event: KeyboardEvent): boolean {
  if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return true;
  return Boolean(document.querySelector('[role="dialog"]'));
}

export function isEnterTargetAllowed(target: HTMLElement | null, shiftKey: boolean): boolean {
  if (!target) return true;
  const tag = target.tagName;
  if (tag === "BUTTON" || tag === "A" || tag === "SELECT") return false;
  if (tag === "TEXTAREA" && shiftKey) return false;
  if (tag === "INPUT" && !target.closest('[aria-label="Formulario de cita"]')) return false;
  return true;
}
