import { describe, expect, it } from "vitest";
import {
  computeWeeklyHoursByWorker,
  computeWorkerDayConflicts,
  diffIsoDays,
  resolveNormalShiftForDate,
  type ScheduleCalendarWeek,
} from "./shiftSchedule.js";

const makeWeek = (
  daysOverride: Partial<Record<number, ScheduleCalendarWeek["days"][number]>>,
): ScheduleCalendarWeek => ({
  created: 1,
  days: [
    daysOverride[0] ?? [],
    daysOverride[1] ?? [],
    daysOverride[2] ?? [],
    daysOverride[3] ?? [],
    daysOverride[4] ?? [],
    daysOverride[5] ?? [],
    daysOverride[6] ?? [],
  ],
});

describe("shiftSchedule — rotating schedules, hours & overlap conflicts", () => {
  it("computes total weekly hours per worker across all centers", () => {
    const week = makeWeek({
      1: [
        { centerIndex: 0, workerIndex: 1, from: 9.5, to: 14, created: 1 },
        { centerIndex: 1, workerIndex: 1, from: 15, to: 18.5, created: 2 },
        { centerIndex: 0, workerIndex: 2, from: 10, to: 18, created: 3 },
      ],
    });
    const hours = computeWeeklyHoursByWorker(week);
    expect(hours.get(1)).toBe(8);
    expect(hours.get(2)).toBe(8);
  });

  it("flags overlapping shifts for the same worker on the same day while allowing adjacent shifts", () => {
    const week = makeWeek({
      2: [
        { centerIndex: 0, workerIndex: 1, from: 9.5, to: 14, created: 1 },
        { centerIndex: 1, workerIndex: 1, from: 13.5, to: 18, created: 2 },
        { centerIndex: 0, workerIndex: 2, from: 9.5, to: 14, created: 3 },
        { centerIndex: 1, workerIndex: 2, from: 14, to: 18, created: 4 },
      ],
    });
    const conflicts = computeWorkerDayConflicts(week);
    expect(conflicts.has("1:2")).toBe(true);
    expect(conflicts.has("2:2")).toBe(false);
  });

  it("resolves rotating multi-week shifts accurately in Europe/Madrid", () => {
    const week1 = makeWeek({
      1: [{ centerIndex: 0, workerIndex: 1, from: 9.5, to: 18, created: 1 }],
    });
    const week2 = makeWeek({
      1: [{ centerIndex: 1, workerIndex: 1, from: 11.5, to: 20, created: 2 }],
    });

    // Calendar starts Monday 2026-04-06 -> week 1; Monday 2026-04-13 -> week 2; Monday 2026-04-20 -> week 1
    expect(diffIsoDays("2026-04-06", "2026-04-13")).toBe(7);
    const secondMondayNoonUtc = Date.UTC(2026, 3, 13, 12, 0, 0);
    const resolved = resolveNormalShiftForDate(
      "2026-04-06",
      [week1, week2],
      secondMondayNoonUtc,
      1,
    );
    expect(resolved.weekNumber).toBe(2);
    expect(resolved.slots).toHaveLength(1);
    expect(resolved.slots[0]?.centerIndex).toBe(1);
  });
});
