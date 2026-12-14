import type { AdminCalendarDetail } from "@in-and-out/domain";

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

/** Extracts the top 6 most-used shift ranges in the current calendar, falling back to defaults. */
export function computeFrequentShiftPresets(weeks: CalendarWeek[]): ShiftPreset[] {
  const counts = new Map<string, { from: number; to: number; count: number }>();
  for (const week of weeks) {
    for (const daySlots of week.days) {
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

/** Returns total weekly hours per workerIndex across all centers in a week. */
export function computeWeeklyHoursByWorker(week: CalendarWeek): Map<number, number> {
  const totals = new Map<number, number>();
  for (let d = 0; d < 7; d += 1) {
    for (const slot of week.days[d] ?? []) {
      const dur = Math.max(0, slot.to - slot.from);
      totals.set(slot.workerIndex, (totals.get(slot.workerIndex) ?? 0) + dur);
    }
  }
  return totals;
}

/**
 * Detects overlapping shifts for the same worker on the same day (across any centers).
 * Returns a Set of keys `"${workerIndex}:${day}"`.
 */
export function computeWorkerDayConflicts(week: CalendarWeek): Set<string> {
  const conflicts = new Set<string>();
  for (let day = 0; day < 7; day += 1) {
    const byWorker = new Map<number, CalendarSlot[]>();
    for (const slot of week.days[day] ?? []) {
      const arr = byWorker.get(slot.workerIndex) ?? [];
      arr.push(slot);
      byWorker.set(slot.workerIndex, arr);
    }
    for (const [workerIndex, slots] of byWorker.entries()) {
      if (slots.length < 2) continue;
      const sorted = [...slots].sort((a, b) => a.from - b.from);
      for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i]!.from < sorted[i - 1]!.to) {
          conflicts.add(`${workerIndex}:${day}`);
          break;
        }
      }
    }
  }
  return conflicts;
}

/** Checks whether a worker's slots for a specific (center, day) differ between two weeks. */
export function isCellDifferentFromBase(
  currentWeek: CalendarWeek,
  baseWeek: CalendarWeek | undefined,
  centerIndex: number,
  workerIndex: number,
  day: number,
): boolean {
  if (!baseWeek) return false;
  const serialize = (w: CalendarWeek) =>
    (w.days[day] ?? [])
      .filter((s) => s.centerIndex === centerIndex && s.workerIndex === workerIndex)
      .map((s) => `${s.from}-${s.to}`)
      .sort((a, b) => a.localeCompare(b))
      .join(",");
  return serialize(currentWeek) !== serialize(baseWeek);
}

export function timestampToMadridIso(ts: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ts));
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

export function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Resolves a worker's normal scheduled shifts for a given exception timestamp
 * based on the calendar's `fromDate` and rotating `weeks`.
 */
export function resolveNormalShiftForDate(
  calendarFromDate: string,
  weeks: CalendarWeek[],
  exceptionTimestamp: number,
  workerIndex: number,
): { weekNumber: number | null; slots: CalendarSlot[] } {
  if (weeks.length === 0) return { weekNumber: null, slots: [] };
  const exIso = timestampToMadridIso(exceptionTimestamp);
  const daysElapsed = diffIsoDays(calendarFromDate, exIso);
  const weeksElapsed = Math.floor(Math.max(0, daysElapsed) / 7);
  const weekIdx = weeksElapsed % weeks.length;
  const [y, m, d] = exIso.split("-").map(Number);
  if (!y || !m || !d) return { weekNumber: weekIdx + 1, slots: [] };
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  const slots = (weeks[weekIdx]?.days[dayOfWeek] ?? []).filter(
    (s) => s.workerIndex === workerIndex,
  );
  return { weekNumber: weekIdx + 1, slots };
}
