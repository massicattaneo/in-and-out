import {
  closureDocSchema,
  getAdminMadridParts,
  toMadridClosureDateSpan,
  type AdminClosureItem,
  type ListAdminClosuresInput,
  type ListAdminClosuresOutput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  CENTER_CLOSURE_TYPES,
  WORKER_CLOSURE_TYPES,
  buildCenterCatalog,
  buildWorkerLabelMap,
  toAdminClosureItem,
  type ParsedClosureDoc,
} from "./closureRecordMapper.js";

function matchesClosureScope(scope: ListAdminClosuresInput["scope"], type: string): boolean {
  if (scope === "centers") return CENTER_CLOSURE_TYPES.has(type);
  if (scope === "workers") return WORKER_CLOSURE_TYPES.has(type);
  return true;
}

function recordClosureYears(yearsSet: Set<number>, fromDate: string, toDate: string): void {
  const fromYear = Number(fromDate.slice(0, 4));
  const toYear = Number(toDate.slice(0, 4));
  if (Number.isFinite(fromYear)) yearsSet.add(fromYear);
  if (Number.isFinite(toYear)) yearsSet.add(toYear);
}

function matchesFieldFilters(doc: ParsedClosureDoc, input: ListAdminClosuresInput): boolean {
  if (input.type && doc.type !== input.type) return false;
  if (input.status && doc.status !== input.status) return false;
  if (input.centerIndex !== undefined && doc.centerIndex !== input.centerIndex) return false;
  if (input.workerIndex !== undefined && doc.workerIndex !== input.workerIndex) return false;
  return true;
}

function matchesSearchQuery(item: AdminClosureItem, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    item.description,
    item.centerLabel ?? "",
    item.workerLabel ?? "",
    item.fromDate,
    item.toDate,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function compareClosureItems(a: AdminClosureItem, b: AdminClosureItem): number {
  if (a.from !== b.from) return a.from - b.from;
  const aCenter = a.centerIndex ?? Number.MAX_SAFE_INTEGER;
  const bCenter = b.centerIndex ?? Number.MAX_SAFE_INTEGER;
  if (aCenter !== bCenter) return aCenter - bCenter;
  return a.created - b.created;
}

function collectFilteredClosures(params: {
  rawClosures: unknown[];
  input: ListAdminClosuresInput;
  centerLabels: Map<number, string>;
  workerLabels: Map<number, string>;
  yearsSet: Set<number>;
}): AdminClosureItem[] {
  const { rawClosures, input, centerLabels, workerLabels, yearsSet } = params;
  const yearStart = `${input.year}-01-01`;
  const yearEnd = `${input.year}-12-31`;
  const normalizedQuery = input.query?.trim().toLowerCase() ?? "";
  const items: AdminClosureItem[] = [];

  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success) continue;

    const doc = parsed.data;
    if (!matchesClosureScope(input.scope, doc.type)) continue;

    const { fromDate, toDate } = toMadridClosureDateSpan(doc.from, doc.to);
    recordClosureYears(yearsSet, fromDate, toDate);

    if (toDate < yearStart || fromDate > yearEnd) continue;
    if (!matchesFieldFilters(doc, input)) continue;

    const item = toAdminClosureItem(doc, centerLabels, workerLabels);
    if (!matchesSearchQuery(item, normalizedQuery)) continue;

    items.push(item);
  }

  return items;
}

export async function listAdminClosures(
  db: Db,
  input: ListAdminClosuresInput,
  nowMs = Date.now(),
): Promise<ListAdminClosuresOutput> {
  const [rawCenters, rawWorkers, rawClosures] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("closures").find({}).sort({ from: 1 }).toArray(),
  ]);

  const { centers, centerLabels } = buildCenterCatalog(rawCenters);
  const workerLabels = buildWorkerLabelMap(rawWorkers);

  const currentYear = getAdminMadridParts(nowMs).year;
  const yearsSet = new Set<number>([currentYear, currentYear + 1, input.year]);

  const items = collectFilteredClosures({
    rawClosures,
    input,
    centerLabels,
    workerLabels,
    yearsSet,
  });

  items.sort(compareClosureItems);
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  return {
    year: input.year,
    availableYears,
    centers,
    items,
  };
}
