import { afterEach, describe, expect, it, vi } from "vitest";
import { getMadridDateParts, madridLocalToUtcMs } from "../repositories/booking.js";
import {
  addCalendarDays,
  computeNextIntervalRunMs,
  computeNextMadridRunMs,
  createDailyMadridScheduler,
} from "./dailyScheduler.js";

describe("dailyScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("adds calendar days safely across month and year boundaries", () => {
    expect(addCalendarDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("schedules today when current Europe/Madrid time is before target hour", () => {
    const nowMs = madridLocalToUtcMs("2026-06-10", 15); // 15:00 Madrid
    const nextMs = computeNextMadridRunMs(nowMs, 18, 0);
    const parts = getMadridDateParts(nextMs);

    expect(parts.dateStr).toBe("2026-06-10");
    expect(parts.timeLabel).toBe("18:00");
  });

  it("schedules tomorrow when current Europe/Madrid time is at or after target hour", () => {
    const nowMs = madridLocalToUtcMs("2026-06-10", 18); // 18:00 Madrid
    const nextMs = computeNextMadridRunMs(nowMs, 18, 0);
    const parts = getMadridDateParts(nextMs);

    expect(parts.dateStr).toBe("2026-06-11");
    expect(parts.timeLabel).toBe("18:00");
  });

  it("preserves 18:00 Europe/Madrid wall-clock across DST spring-forward", () => {
    // 2026-03-29 is DST spring-forward in Europe/Madrid (UTC+1 -> UTC+2)
    const nowMs = madridLocalToUtcMs("2026-03-28", 19);
    const nextMs = computeNextMadridRunMs(nowMs, 18, 0);
    const parts = getMadridDateParts(nextMs);

    expect(parts.dateStr).toBe("2026-03-29");
    expect(parts.timeLabel).toBe("18:00");
  });

  it("runs scheduled jobs, reschedules them, and cleans up on stop()", async () => {
    vi.useFakeTimers();
    const startMs = madridLocalToUtcMs("2026-06-10", 17.5); // 17:30 Madrid
    vi.setSystemTime(startMs);

    const run = vi.fn().mockResolvedValue({ sent: 1 });
    const scheduler = createDailyMadridScheduler(
      [{ name: "booking-reminders", hour: 18, minute: 0, run }],
      { now: () => Date.now() },
    );

    scheduler.start();
    await vi.advanceTimersByTimeAsync(29 * 60 * 1000);
    expect(run).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(run).toHaveBeenCalledTimes(1);

    // Next day at 18:00
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);

    scheduler.stop();
    await vi.advanceTimersByTimeAsync(48 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("aligns interval jobs to clock boundaries (:00, :30) and repeats every interval", async () => {
    vi.useFakeTimers();
    const startMs = madridLocalToUtcMs("2026-06-10", 14.2); // 14:12 Madrid
    vi.setSystemTime(startMs);

    const nextMs = computeNextIntervalRunMs(startMs, 30);
    expect(getMadridDateParts(nextMs).timeLabel).toBe("14:30");

    const run = vi.fn().mockResolvedValue({ inserted: 1 });
    const scheduler = createDailyMadridScheduler(
      [{ kind: "interval", name: "worker-hours", intervalMinutes: 30, run }],
      { now: () => Date.now() },
    );

    scheduler.start();
    await vi.advanceTimersByTimeAsync(17 * 60 * 1000);
    expect(run).not.toHaveBeenCalled();

    // Reaches 14:30
    await vi.advanceTimersByTimeAsync(1 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(1);

    // Reaches 15:00
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);

    scheduler.stop();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
