import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  adminMadridHourToUtcMs,
  calculateDesktopTreatmentsTotal,
  type DesktopBookingEvent,
  type DesktopBookingProcess,
  type DesktopBookingsDayResponse,
  type DesktopBookingWorker,
  type DesktopClientSummary,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { addDaysToDateStr, NEW_EVENT_ID } from "../appointmentUtils";
import type {
  AppointmentEditorRouteParams,
  CashModalLaunchState,
  NoteModalTarget,
} from "./appointmentTypes";

const CONFLICT_NOTICE = "Parece que ya hay una cita en esas horas";

export function buildAppointmentEditorUrl(params: AppointmentEditorRouteParams): string {
  const sp = new URLSearchParams();
  sp.set("date", params.dateStr);
  sp.set("start", String(params.startMs));
  sp.set("end", String(params.endMs));
  sp.set("duration", String(params.duration));
  if (params.processId !== undefined) sp.set("processId", String(params.processId));
  if (params.summary) sp.set("summary", params.summary);
  if (params.treatmentQuery) sp.set("q", params.treatmentQuery);
  return `/citas/${encodeURIComponent(params.workerId)}/${encodeURIComponent(params.eventId)}?${sp.toString()}`;
}

export function buildCashModalLaunchState(
  ev: DesktopBookingEvent,
  schedule: DesktopBookingsDayResponse,
): CashModalLaunchState {
  const hasTreatments = ev.treatments.length > 0;
  const trtTitles = ev.treatments
    .map((id) => schedule.treatments.find((t) => t.id === id)?.title ?? "")
    .filter(Boolean)
    .join(", ");
  const total = hasTreatments
    ? calculateDesktopTreatmentsTotal({
        treatmentIds: ev.treatments,
        treatments: schedule.treatments,
        promotions: schedule.promotions,
        bonusCards: schedule.bonusCards,
      }).real
    : undefined;

  const worker = schedule.workers.find((w) => w.id === ev.workerId);
  const shift = worker ? schedule.dayShifts.find((s) => s.workerIndex === worker.index) : undefined;
  const center = shift ? schedule.centers.find((c) => c.index === shift.centerIndex) : undefined;
  const defaultCenterId = (center?.id ??
    schedule.editableCenters[0]?.id ??
    "salitre") as LegacyCenterId;

  const clientSummary: DesktopClientSummary | null = ev.clientId
    ? {
        id: ev.clientId,
        name: ev.clientName,
        surname: ev.clientSurname,
        tel: ev.clientTel,
        email: ev.clientEmail || ev.email,
        user: defaultCenterId,
      }
    : null;

  return {
    open: true,
    bookingId: ev.id,
    client: clientSummary,
    amount: total,
    description: trtTitles || ev.summary.trim(),
    cart: [...ev.treatments],
    centerId: defaultCenterId,
  };
}

function createEmptyBlockPayload(params: {
  workerId: string;
  start: number;
  end: number;
  summary: string;
  processId: number;
}) {
  return {
    workerId: params.workerId,
    start: params.start,
    end: params.end,
    summary: params.summary,
    label: "",
    processId: params.processId,
    clientId: "",
    email: "",
    treatments: [] as string[],
    blockedWith: "",
    sendConfirmationEmail: false,
    skipCheckAvailability: false,
  };
}

interface DropTemplateActionParams {
  desktopClient: DesktopApiClient;
  worker: DesktopBookingWorker;
  decimalHour: number;
  template: DesktopBookingProcess;
  schedule: DesktopBookingsDayResponse;
  dateStr: string;
  reloadDay: (dateStr: string) => Promise<void>;
  notify: (message: string) => void;
  openHolidays: (worker: DesktopBookingWorker) => void;
  navigate: (url: string) => void;
}

async function createSingleWorkerFullDayBlock(params: DropTemplateActionParams): Promise<void> {
  const shift = params.schedule.dayShifts.find((s) => s.workerIndex === params.worker.index);
  const from = shift && shift.to > shift.from ? shift.from : 9.5;
  const to = shift && shift.to > shift.from ? shift.to : 20;
  try {
    await params.desktopClient.bookings.create.mutate(
      createEmptyBlockPayload({
        workerId: params.worker.id,
        start: adminMadridHourToUtcMs(params.dateStr, from),
        end: adminMadridHourToUtcMs(params.dateStr, to),
        summary: params.template.summary,
        processId: params.template.processId,
      }),
    );
    await params.reloadDay(params.dateStr);
  } catch {
    params.notify(CONFLICT_NOTICE);
  }
}

async function createAllWorkersFullDayBlocks(params: DropTemplateActionParams): Promise<void> {
  let hadConflict = false;
  for (const targetWorker of params.schedule.workers) {
    const shift = params.schedule.dayShifts.find((s) => s.workerIndex === targetWorker.index);
    if (!shift || shift.to <= shift.from) continue;
    try {
      await params.desktopClient.bookings.create.mutate(
        createEmptyBlockPayload({
          workerId: targetWorker.id,
          start: adminMadridHourToUtcMs(params.dateStr, shift.from),
          end: adminMadridHourToUtcMs(params.dateStr, shift.to),
          summary: params.template.summary,
          processId: params.template.processId,
        }),
      );
    } catch {
      hadConflict = true;
    }
  }
  if (hadConflict) params.notify(CONFLICT_NOTICE);
  await params.reloadDay(params.dateStr);
}

async function createWorkerBreakBlock(params: DropTemplateActionParams): Promise<void> {
  if (!params.worker.breakTimeDuration || params.worker.breakTimeDuration <= 0) return;
  const startMs = adminMadridHourToUtcMs(params.dateStr, params.decimalHour);
  const endMs = adminMadridHourToUtcMs(
    params.dateStr,
    params.decimalHour + params.worker.breakTimeDuration,
  );
  try {
    await params.desktopClient.bookings.create.mutate(
      createEmptyBlockPayload({
        workerId: params.worker.id,
        start: startMs,
        end: endMs,
        summary: params.template.summary,
        processId: params.template.processId,
      }),
    );
    await params.reloadDay(params.dateStr);
  } catch {
    params.notify(CONFLICT_NOTICE);
  }
}

function navigateToNewTemplateBooking(params: DropTemplateActionParams): void {
  const dur = params.template.duration > 0 ? params.template.duration : 0.5;
  const startMs = adminMadridHourToUtcMs(params.dateStr, params.decimalHour);
  const endMs = adminMadridHourToUtcMs(params.dateStr, params.decimalHour + dur);
  params.navigate(
    buildAppointmentEditorUrl({
      dateStr: params.dateStr,
      workerId: params.worker.id,
      eventId: NEW_EVENT_ID,
      startMs,
      endMs,
      duration: dur,
      processId: params.template.processId,
      summary: params.template.summary,
      treatmentQuery:
        params.template.processId < 90 ? params.template.summary.toLowerCase() : undefined,
    }),
  );
}

export async function applyDroppedBookingTemplate(params: DropTemplateActionParams): Promise<void> {
  if (params.template.processId === 99) {
    await createSingleWorkerFullDayBlock(params);
    return;
  }
  if (params.template.processId === 100) {
    params.openHolidays(params.worker);
    return;
  }
  if (params.template.processId === 101) {
    await createAllWorkersFullDayBlocks(params);
    return;
  }
  if (params.template.processId === 102) {
    await createWorkerBreakBlock(params);
    return;
  }
  navigateToNewTemplateBooking(params);
}

export async function rescheduleBookingEvent(params: {
  desktopClient: DesktopApiClient;
  targetWorker: DesktopBookingWorker;
  decimalHour: number;
  ev: DesktopBookingEvent;
  dateStr: string;
  reloadDay: (dateStr: string) => Promise<void>;
  notify: (message: string) => void;
}): Promise<void> {
  const startMs = adminMadridHourToUtcMs(params.dateStr, params.decimalHour);
  const endMs = startMs + Math.round(params.ev.duration * 60 * 60 * 1000);
  try {
    await params.desktopClient.bookings.update.mutate({
      id: params.ev.id,
      workerId: params.targetWorker.id,
      start: startMs,
      end: endMs,
      summary: params.ev.summary,
      label: params.ev.label,
      processId: params.ev.processId,
      clientId: params.ev.clientId,
      email: params.ev.email,
      treatments: params.ev.treatments,
      blockedWith: params.ev.blockedWith,
      skipCheckAvailability: false,
    });
    await params.reloadDay(params.dateStr);
  } catch {
    params.notify(CONFLICT_NOTICE);
  }
}

export async function persistWorkerDayNote(params: {
  desktopClient: DesktopApiClient;
  target: NoteModalTarget;
  trimmedText: string;
  dateStr: string;
}): Promise<void> {
  const { existing, worker } = params.target;
  if (existing && !params.trimmedText) {
    await params.desktopClient.bookings.delete.mutate({
      id: existing.id,
      motivation: "Cambios de nota",
    });
    return;
  }
  if (existing) {
    await params.desktopClient.bookings.update.mutate({
      id: existing.id,
      workerId: worker.id,
      start: existing.start,
      end: existing.end,
      summary: params.trimmedText,
      label: existing.label,
      processId: 96,
      clientId: "",
      email: "",
      treatments: [],
      blockedWith: "",
      skipCheckAvailability: true,
    });
    return;
  }
  if (!params.trimmedText) return;
  await params.desktopClient.bookings.create.mutate({
    workerId: worker.id,
    start: adminMadridHourToUtcMs(params.dateStr, 20.5),
    end: adminMadridHourToUtcMs(params.dateStr, 21.5),
    summary: params.trimmedText,
    label: "",
    processId: 96,
    clientId: "",
    email: "",
    treatments: [],
    blockedWith: "",
    sendConfirmationEmail: false,
    skipCheckAvailability: true,
  });
}

async function createHolidayForSingleDay(params: {
  desktopClient: DesktopApiClient;
  worker: DesktopBookingWorker;
  currentSchedule: DesktopBookingsDayResponse;
  selectedDate: string;
  dateStr: string;
}): Promise<boolean> {
  try {
    const daySchedule =
      params.dateStr === params.selectedDate
        ? params.currentSchedule
        : await params.desktopClient.bookings.day.query({ date: params.dateStr });
    const shift = daySchedule.dayShifts.find((s) => s.workerIndex === params.worker.index);
    const from = shift && shift.to > shift.from ? shift.from : 9.5;
    const to = shift && shift.to > shift.from ? shift.to : 20;
    await params.desktopClient.bookings.create.mutate(
      createEmptyBlockPayload({
        workerId: params.worker.id,
        start: adminMadridHourToUtcMs(params.dateStr, from),
        end: adminMadridHourToUtcMs(params.dateStr, to),
        summary: "Vacaciones",
        processId: 100,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function persistWorkerHolidaysRange(params: {
  desktopClient: DesktopApiClient;
  worker: DesktopBookingWorker;
  currentSchedule: DesktopBookingsDayResponse;
  selectedDate: string;
  fromDate: string;
  toDate: string;
}): Promise<boolean> {
  let cursor = params.fromDate;
  let safety = 0;
  let hadConflict = false;
  while (cursor <= params.toDate && safety < 90) {
    safety += 1;
    const created = await createHolidayForSingleDay({
      desktopClient: params.desktopClient,
      worker: params.worker,
      currentSchedule: params.currentSchedule,
      selectedDate: params.selectedDate,
      dateStr: cursor,
    });
    if (!created) hadConflict = true;
    cursor = addDaysToDateStr(cursor, 1);
  }
  return hadConflict;
}
