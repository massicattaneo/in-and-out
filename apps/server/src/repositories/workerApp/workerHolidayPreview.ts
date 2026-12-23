import {
  calculateHolidayDuration,
  computeWorkerHolidayBalance,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  workerHolidayPreviewOutputSchema,
  type ClosureDoc,
  type WorkerDoc,
  type WorkerHolidayPreviewInput,
  type WorkerHolidayPreviewOutput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ensureWorkerHolidaysIndexes } from "../adminWorkerHolidays.js";
import { formatSpanishDate } from "./scheduleDocuments.js";
import { loadHolidayPlanningContext, type HolidayPlanningContext } from "./workerHolidayBalance.js";

function buildHolidayPreviewOutput(params: {
  year: number;
  workingDays: number;
  availableBefore: number;
  remainingAfter: number;
  earliestAllowedDate: string;
  canSubmit: boolean;
  reason: string | null;
}): WorkerHolidayPreviewOutput {
  return workerHolidayPreviewOutputSchema.parse(params);
}

function hasOverlappingWorkerHoliday(params: {
  holidayClosures: readonly ClosureDoc[];
  workerIndex: number;
  fromMs: number;
  toMs: number;
}): boolean {
  const { holidayClosures, workerIndex, fromMs, toMs } = params;
  return holidayClosures.some(
    (closure) =>
      closure.workerIndex === workerIndex &&
      (closure.status === "pending" || closure.status === "accepted") &&
      closure.from <= toMs &&
      closure.to >= fromMs,
  );
}

function findHolidayRangeRejection(params: {
  input: WorkerHolidayPreviewInput;
  workerIndex: number;
  fromMs: number;
  toMs: number;
  workingDays: number;
  availableBefore: number;
  remainingAfter: number;
  context: HolidayPlanningContext;
}): { workingDays: number; remainingAfter: number; reason: string } | null {
  const {
    input,
    workerIndex,
    fromMs,
    toMs,
    workingDays,
    availableBefore,
    remainingAfter,
    context,
  } = params;

  if (input.fromDate < context.earliestAllowedDate) {
    return {
      workingDays,
      remainingAfter,
      reason: `Debes solicitar las vacaciones con al menos ${context.minDaysHolidayRequest} días de antelación (a partir del ${formatSpanishDate(context.earliestAllowedDate)}).`,
    };
  }

  if (workingDays <= 0) {
    return {
      workingDays: 0,
      remainingAfter: availableBefore,
      reason: "El rango seleccionado no incluye días laborables.",
    };
  }

  if (
    hasOverlappingWorkerHoliday({
      holidayClosures: context.holidayClosures,
      workerIndex,
      fromMs,
      toMs,
    })
  ) {
    return {
      workingDays,
      remainingAfter: availableBefore,
      reason: "Ya tienes una solicitud o periodo de vacaciones que coincide con estas fechas.",
    };
  }

  if (remainingAfter < 0 || workingDays > availableBefore) {
    return {
      workingDays,
      remainingAfter,
      reason: `No tienes suficientes días disponibles (${availableBefore} disponibles, solicitas ${workingDays}).`,
    };
  }

  return null;
}

function evaluateCandidateHolidayRange(params: {
  input: WorkerHolidayPreviewInput;
  workerIndex: number;
  fromYear: number;
  asOfDate: string;
  availableBefore: number;
  context: HolidayPlanningContext;
}): WorkerHolidayPreviewOutput {
  const { input, workerIndex, fromYear, asOfDate, availableBefore, context } = params;
  const { startMs: fromMs } = getMadridDateStartEndMs(input.fromDate);
  const { endMs: toMs } = getMadridDateStartEndMs(input.toDate);

  const workingDays = calculateHolidayDuration({
    from: fromMs,
    to: toMs,
    workerIndex,
    bankHolidays: context.bankHolidays,
    resolveWorkerCenterForDate: context.resolveCenter,
  });

  const balanceAfter = computeWorkerHolidayBalance({
    entries: context.ledgerEntries,
    holidays: [
      ...context.holidayClosures,
      { workerIndex, type: "holiday", status: "pending", from: fromMs, to: toMs },
    ],
    bankHolidays: context.bankHolidays,
    workerIndex,
    year: fromYear,
    asOfDate,
    resolveWorkerCenterForDate: context.resolveCenter,
  });

  const rejection = findHolidayRangeRejection({
    input,
    workerIndex,
    fromMs,
    toMs,
    workingDays,
    availableBefore,
    remainingAfter: balanceAfter.availableDays,
    context,
  });

  return buildHolidayPreviewOutput({
    year: fromYear,
    workingDays: rejection ? rejection.workingDays : workingDays,
    availableBefore,
    remainingAfter: rejection ? rejection.remainingAfter : balanceAfter.availableDays,
    earliestAllowedDate: context.earliestAllowedDate,
    canSubmit: rejection === null,
    reason: rejection ? rejection.reason : null,
  });
}

/** Evaluates a candidate holiday date range against studio rules and the worker's FEFO balance. */
export async function previewWorkerHolidayRequest(
  db: Db,
  worker: WorkerDoc,
  input: WorkerHolidayPreviewInput,
  nowMs = Date.now(),
): Promise<WorkerHolidayPreviewOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = getAdminMadridParts(nowMs).dateStr;
  const fromYear = Number(input.fromDate.slice(0, 4));
  const toYear = Number(input.toDate.slice(0, 4));

  const context = await loadHolidayPlanningContext({
    db,
    workerIndex: worker.index,
    year: fromYear,
    asOfDate,
  });

  const balanceBefore = computeWorkerHolidayBalance({
    entries: context.ledgerEntries,
    holidays: context.holidayClosures,
    bankHolidays: context.bankHolidays,
    workerIndex: worker.index,
    year: fromYear,
    asOfDate,
    resolveWorkerCenterForDate: context.resolveCenter,
  });

  if (input.toDate < input.fromDate) {
    return buildHolidayPreviewOutput({
      year: fromYear,
      workingDays: 0,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate: context.earliestAllowedDate,
      canSubmit: false,
      reason: "La fecha de fin debe ser igual o posterior a la fecha de inicio.",
    });
  }

  if (fromYear !== toYear) {
    return buildHolidayPreviewOutput({
      year: fromYear,
      workingDays: 0,
      availableBefore: balanceBefore.availableDays,
      remainingAfter: balanceBefore.availableDays,
      earliestAllowedDate: context.earliestAllowedDate,
      canSubmit: false,
      reason: "Las solicitudes de vacaciones deben pertenecer al mismo año natural.",
    });
  }

  return evaluateCandidateHolidayRange({
    input,
    workerIndex: worker.index,
    fromYear,
    asOfDate,
    availableBefore: balanceBefore.availableDays,
    context,
  });
}
