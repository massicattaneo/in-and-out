import {
  apiError,
  centerDocSchema,
  closureDocSchema,
  diffCalendarDays,
  toMadridClosureDateSpan,
  workerDocSchema,
  type AdminClosureCenterOption,
  type AdminClosureItem,
  type ApiError,
} from "@in-and-out/domain";
import { ObjectId, type Filter } from "mongodb";

export type ParsedClosureDoc = ReturnType<typeof closureDocSchema.parse>;

export const CENTER_CLOSURE_TYPES = new Set(["bankHoliday", "closure"]);
export const WORKER_CLOSURE_TYPES = new Set(["holiday", "exception"]);

export function buildClosureIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const candidates: Array<string | ObjectId> = [id];
  if (ObjectId.isValid(id)) {
    candidates.push(new ObjectId(id));
  }
  return candidates.length === 1 ? { _id: id } : { _id: { $in: candidates } };
}

export function closureInternalError(message: string, originalError: unknown): ApiError {
  return apiError({
    code: "INTERNAL_SERVER_ERROR",
    message,
    service: "admin-closures",
    originalError,
  });
}

export function toAdminClosureItem(
  raw: ParsedClosureDoc,
  centerLabels: Map<number, string>,
  workerLabels: Map<number, string>,
): AdminClosureItem {
  const { fromDate, toDate } = toMadridClosureDateSpan(raw.from, raw.to);
  const daysCount = Math.max(1, diffCalendarDays(fromDate, toDate) + 1);
  const centerIndex = raw.centerIndex ?? null;
  const workerIndex = raw.workerIndex ?? null;

  return {
    id: raw._id,
    type: raw.type,
    description: raw.description,
    status: raw.status ?? null,
    centerIndex,
    centerLabel:
      centerIndex !== null ? (centerLabels.get(centerIndex) ?? `Centro #${centerIndex}`) : null,
    workerIndex,
    workerLabel:
      workerIndex !== null ? (workerLabels.get(workerIndex) ?? `Empleado #${workerIndex}`) : null,
    from: raw.from,
    to: raw.to,
    fromDate,
    toDate,
    daysCount,
    created: raw.created,
  };
}

export function buildCenterCatalog(rawCenters: unknown[]): {
  centers: AdminClosureCenterOption[];
  centerLabels: Map<number, string>;
} {
  const centers: AdminClosureCenterOption[] = [];
  const centerLabels = new Map<number, string>();

  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    centerLabels.set(parsed.data.index, parsed.data.label);
    centers.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      color: parsed.data.color,
      closed: parsed.data.closed,
      physical: parsed.data.physical,
    });
  }

  return { centers, centerLabels };
}

export function buildWorkerLabelMap(rawWorkers: unknown[]): Map<number, string> {
  const workerLabels = new Map<number, string>();

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerLabels.set(parsed.data.index, parsed.data.label);
  }

  return workerLabels;
}
