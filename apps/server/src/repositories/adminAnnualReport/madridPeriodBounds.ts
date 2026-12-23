import { madridLocalToUtcMs } from "../booking.js";

export const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function getMadridQuarterRangeMs(
  year: number,
  quarter: 1 | 2 | 3 | 4,
): { startMs: number; endMs: number } {
  const startMonth = (quarter - 1) * 3 + 1;
  const startIso = `${String(year).padStart(4, "0")}-${String(startMonth).padStart(2, "0")}-01`;
  const nextYear = quarter === 4 ? year + 1 : year;
  const nextMonth = quarter === 4 ? 1 : startMonth + 3;
  const nextStartIso = `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01`;
  return {
    startMs: madridLocalToUtcMs(startIso, 0),
    endMs: madridLocalToUtcMs(nextStartIso, 0) - 1,
  };
}

export function getMadridYearRangeMs(year: number): { startMs: number; endMs: number } {
  return {
    startMs: madridLocalToUtcMs(`${String(year).padStart(4, "0")}-01-01`, 0),
    endMs: madridLocalToUtcMs(`${String(year + 1).padStart(4, "0")}-01-01`, 0) - 1,
  };
}
