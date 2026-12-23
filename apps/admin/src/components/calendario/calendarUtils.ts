import {
  computeWeeklyHoursByWorker,
  computeWorkerDayConflicts,
  diffIsoDays,
  resolveNormalShiftForDate,
  timestampToMadridIsoDate,
  type AdminCalendarDetail,
} from "@in-and-out/domain";

export {
  computeWeeklyHoursByWorker,
  computeWorkerDayConflicts,
  diffIsoDays,
  resolveNormalShiftForDate,
};

export const timestampToMadridIso = timestampToMadridIsoDate;

export type CalendarWeek = AdminCalendarDetail["weeks"][number];
export type CalendarSlot = CalendarWeek["days"][number][number];

export const WORKING_HOURS: number[] = [];
for (let h = 9; h <= 21; h += 0.25) {
  WORKING_HOURS.push(h);
}

export const WEEKDAYS = [
  { day: 1, short: "Lun", label: "Lunes" },
  { day: 2, short: "Mar", label: "Martes" },
  { day: 3, short: "Mié", label: "Miércoles" },
  { day: 4, short: "Jue", label: "Jueves" },
  { day: 5, short: "Vie", label: "Viernes" },
] as const;

export interface ShiftPreset {
  from: number;
  to: number;
  label: string;
}

const DEFAULT_PRESETS: ShiftPreset[] = [
  { from: 9.5, to: 18, label: "09:30–18:00" },
  { from: 10, to: 18.5, label: "10:00–18:30" },
  { from: 11.5, to: 20, label: "11:30–20:00" },
  { from: 12, to: 20, label: "12:00–20:00" },
  { from: 9.5, to: 15, label: "09:30–15:00" },
];

export function formatDecimalHour(value: number): string {
  const hours = Math.floor(value);
  const mins = Math.round((value - hours) * 60);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function formatIsoDateEs(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatTimestampEs(ts: number): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ts));
}

export function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function createEmptyWeek(seed: number): CalendarWeek {
  return {
    created: seed,
    days: [[], [], [], [], [], [], []],
  };
}

export function cloneWeekWithFreshTimestamps(week: CalendarWeek, baseSeed: number): CalendarWeek {
  let offset = 1;
  const cloneSlots = (slots: CalendarSlot[]): CalendarSlot[] =>
    slots.map((slot) => ({
      ...slot,
      created: baseSeed + offset++,
    }));

  return {
    created: baseSeed,
    days: [
      cloneSlots(week.days[0]),
      cloneSlots(week.days[1]),
      cloneSlots(week.days[2]),
      cloneSlots(week.days[3]),
      cloneSlots(week.days[4]),
      cloneSlots(week.days[5]),
      cloneSlots(week.days[6]),
    ],
  };
}

export function cloneWeeksDeep(weeks: CalendarWeek[]): CalendarWeek[] {
  return weeks.map((w) => ({
    created: w.created,
    days: [
      w.days[0].map((s) => ({ ...s })),
      w.days[1].map((s) => ({ ...s })),
      w.days[2].map((s) => ({ ...s })),
      w.days[3].map((s) => ({ ...s })),
      w.days[4].map((s) => ({ ...s })),
      w.days[5].map((s) => ({ ...s })),
      w.days[6].map((s) => ({ ...s })),
    ],
  }));
}

interface ShiftFrequencyBucket {
  from: number;
  to: number;
  count: number;
}

function accumulateSlotFrequencies(
  counts: Map<string, ShiftFrequencyBucket>,
  daySlots: CalendarSlot[],
): void {
  for (const slot of daySlots) {
    if (slot.to <= slot.from) continue;
    const key = `${slot.from}-${slot.to}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { from: slot.from, to: slot.to, count: 1 });
    }
  }
}

/** Extracts the top 6 most-used shift ranges in the current calendar, falling back to defaults. */
export function computeFrequentShiftPresets(weeks: CalendarWeek[]): ShiftPreset[] {
  const counts = new Map<string, ShiftFrequencyBucket>();
  for (const week of weeks) {
    for (const daySlots of week.days) {
      accumulateSlotFrequencies(counts, daySlots);
    }
  }

  const sorted = Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((item) => ({
      from: item.from,
      to: item.to,
      label: `${formatDecimalHour(item.from)}–${formatDecimalHour(item.to)}`,
    }));

  return sorted.length >= 3 ? sorted : DEFAULT_PRESETS;
}

export interface CalendarCellDiffParams {
  currentWeek: CalendarWeek;
  baseWeek: CalendarWeek | undefined;
  centerIndex: number;
  workerIndex: number;
  day: number;
}

type LegacyCellDiffArgs = [
  currentWeek: CalendarWeek,
  baseWeek: CalendarWeek | undefined,
  centerIndex: number,
  workerIndex: number,
  day: number,
];

function serializeWorkerDaySlots(
  week: CalendarWeek,
  target: Pick<CalendarCellDiffParams, "centerIndex" | "workerIndex" | "day">,
): string {
  return (week.days[target.day] ?? [])
    .filter((s) => s.centerIndex === target.centerIndex && s.workerIndex === target.workerIndex)
    .map((s) => `${s.from}-${s.to}`)
    .sort((a, b) => a.localeCompare(b))
    .join(",");
}

function normalizeCellDiffParams(
  args: [CalendarCellDiffParams] | LegacyCellDiffArgs,
): CalendarCellDiffParams {
  if (args.length === 1) return args[0];
  return {
    currentWeek: args[0],
    baseWeek: args[1],
    centerIndex: args[2],
    workerIndex: args[3],
    day: args[4],
  };
}

/** Checks whether a worker's slots for a specific (center, day) differ between two weeks. */
export function isCellDifferentFromBase(
  ...args: [CalendarCellDiffParams] | LegacyCellDiffArgs
): boolean {
  const params = normalizeCellDiffParams(args);
  if (!params.baseWeek) return false;
  return (
    serializeWorkerDaySlots(params.currentWeek, params) !==
    serializeWorkerDaySlots(params.baseWeek, params)
  );
}

export function formatLongDateEs(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const formatted = new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}
