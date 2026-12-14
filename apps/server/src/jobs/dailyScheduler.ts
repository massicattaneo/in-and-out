import { getMadridDateParts, madridLocalToUtcMs } from "../repositories/booking.js";

export interface JobLogger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  warn: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/** Adds whole calendar days to a `YYYY-MM-DD` date string without local-timezone drift. */
export function addCalendarDays(dateStr: string, days: number): string {
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const utcDate = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr) + days, 12, 0, 0),
  );
  return `${String(utcDate.getUTCFullYear()).padStart(4, "0")}-${String(utcDate.getUTCMonth() + 1).padStart(2, "0")}-${String(utcDate.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Computes the next UTC epoch timestamp for a daily `HH:mm` wall-clock schedule in `Europe/Madrid`.
 * Handles DST transitions automatically via `madridLocalToUtcMs`.
 */
export function computeNextMadridRunMs(nowMs: number, hour: number, minute = 0): number {
  const todayStr = getMadridDateParts(nowMs).dateStr;
  const decimalHour = hour + minute / 60;
  const todayTargetMs = madridLocalToUtcMs(todayStr, decimalHour);
  if (todayTargetMs > nowMs) {
    return todayTargetMs;
  }
  const tomorrowStr = addCalendarDays(todayStr, 1);
  return madridLocalToUtcMs(tomorrowStr, decimalHour);
}

/**
 * Computes the next clock-aligned UTC epoch timestamp for a repeating minute interval
 * (e.g. `intervalMinutes = 30` aligns cleanly to `:00` and `:30`).
 */
export function computeNextIntervalRunMs(nowMs: number, intervalMinutes: number): number {
  const safeMinutes = Math.max(1, Math.floor(intervalMinutes));
  const stepMs = safeMinutes * 60 * 1000;
  return Math.floor(nowMs / stepMs) * stepMs + stepMs;
}

export interface DailyMadridJob {
  kind?: "daily";
  name: string;
  /** Wall-clock hour in `Europe/Madrid` (0–23). */
  hour: number;
  /** Wall-clock minute in `Europe/Madrid` (0–59, defaults to 0). */
  minute?: number;
  run: () => Promise<unknown>;
}

export interface IntervalMadridJob {
  kind: "interval";
  name: string;
  /** Repeating clock-aligned interval in minutes (e.g. 30 -> :00, :30). */
  intervalMinutes: number;
  run: () => Promise<unknown>;
}

export type ScheduledMadridJob = DailyMadridJob | IntervalMadridJob;

export interface DailyMadridSchedulerOptions {
  logger?: JobLogger;
  now?: () => number;
}

export interface DailyMadridScheduler {
  start: () => void;
  stop: () => void;
  runNow: (name: string) => Promise<void>;
}

/**
 * Lightweight, zero-dependency scheduler supporting daily `Europe/Madrid` wall-clock jobs
 * and clock-aligned repeating interval jobs. Guards against overlapping runs and cleans up on `stop()`.
 */
export function createDailyMadridScheduler(
  jobs: readonly ScheduledMadridJob[],
  options: DailyMadridSchedulerOptions = {},
): DailyMadridScheduler {
  const now = options.now ?? (() => Date.now());
  const logger = options.logger;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const running = new Set<string>();
  let stopped = true;

  const executeJob = async (job: ScheduledMadridJob): Promise<void> => {
    if (running.has(job.name)) {
      logger?.warn(
        { job: job.name },
        "Skipping scheduled job because previous run is still active",
      );
      return;
    }
    running.add(job.name);
    const startedAt = now();
    logger?.info({ job: job.name }, "Starting scheduled job");
    try {
      const result = await job.run();
      logger?.info(
        { job: job.name, durationMs: now() - startedAt, result },
        "Completed scheduled job",
      );
    } catch (error) {
      logger?.error(
        { job: job.name, durationMs: now() - startedAt, err: error },
        "Scheduled job failed",
      );
    } finally {
      running.delete(job.name);
    }
  };

  const scheduleNext = (job: ScheduledMadridJob) => {
    if (stopped) return;
    const currentMs = now();
    const nextRunMs =
      job.kind === "interval"
        ? computeNextIntervalRunMs(currentMs, job.intervalMinutes)
        : computeNextMadridRunMs(currentMs, job.hour, job.minute ?? 0);
    const delayMs = Math.max(1, nextRunMs - currentMs);

    logger?.info(
      job.kind === "interval"
        ? {
            job: job.name,
            nextRunAt: new Date(nextRunMs).toISOString(),
            intervalMinutes: job.intervalMinutes,
          }
        : {
            job: job.name,
            nextRunAt: new Date(nextRunMs).toISOString(),
            madridSchedule: `${String(job.hour).padStart(2, "0")}:${String(job.minute ?? 0).padStart(2, "0")}`,
          },
      "Scheduled job",
    );

    const timer = setTimeout(() => {
      timers.delete(job.name);
      if (stopped) return;
      void executeJob(job).finally(() => {
        if (!stopped) {
          scheduleNext(job);
        }
      });
    }, delayMs);

    timer.unref?.();
    timers.set(job.name, timer);
  };

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      for (const job of jobs) {
        scheduleNext(job);
      }
    },
    stop() {
      stopped = true;
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    },
    async runNow(name: string) {
      const job = jobs.find((j) => j.name === name);
      if (!job) {
        throw new Error(`Unknown scheduled job: ${name}`);
      }
      await executeJob(job);
    },
  };
}
