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

interface SchedulerRuntimeState {
  now: () => number;
  logger?: JobLogger;
  timers: Map<string, ReturnType<typeof setTimeout>>;
  running: Set<string>;
  stopped: boolean;
}

function resolveNextJobRunMs(job: ScheduledMadridJob, currentMs: number): number {
  if (job.kind === "interval") {
    return computeNextIntervalRunMs(currentMs, job.intervalMinutes);
  }
  return computeNextMadridRunMs(currentMs, job.hour, job.minute ?? 0);
}

function buildScheduleLogFields(
  job: ScheduledMadridJob,
  nextRunMs: number,
): Record<string, unknown> {
  if (job.kind === "interval") {
    return {
      job: job.name,
      nextRunAt: new Date(nextRunMs).toISOString(),
      intervalMinutes: job.intervalMinutes,
    };
  }

  return {
    job: job.name,
    nextRunAt: new Date(nextRunMs).toISOString(),
    madridSchedule: `${String(job.hour).padStart(2, "0")}:${String(job.minute ?? 0).padStart(2, "0")}`,
  };
}

async function executeScheduledJob(
  job: ScheduledMadridJob,
  state: SchedulerRuntimeState,
): Promise<void> {
  if (state.running.has(job.name)) {
    state.logger?.warn(
      { job: job.name },
      "Skipping scheduled job because previous run is still active",
    );
    return;
  }

  state.running.add(job.name);
  const startedAt = state.now();
  state.logger?.info({ job: job.name }, "Starting scheduled job");

  try {
    const result = await job.run();
    state.logger?.info(
      { job: job.name, durationMs: state.now() - startedAt, result },
      "Completed scheduled job",
    );
  } catch (error) {
    state.logger?.error(
      { job: job.name, durationMs: state.now() - startedAt, err: error },
      "Scheduled job failed",
    );
  } finally {
    state.running.delete(job.name);
  }
}

function scheduleNextJobRun(job: ScheduledMadridJob, state: SchedulerRuntimeState): void {
  if (state.stopped) return;

  const currentMs = state.now();
  const nextRunMs = resolveNextJobRunMs(job, currentMs);
  const delayMs = Math.max(1, nextRunMs - currentMs);

  state.logger?.info(buildScheduleLogFields(job, nextRunMs), "Scheduled job");

  const timer = setTimeout(() => {
    state.timers.delete(job.name);
    if (state.stopped) return;
    void executeScheduledJob(job, state).finally(() => {
      if (!state.stopped) {
        scheduleNextJobRun(job, state);
      }
    });
  }, delayMs);

  timer.unref?.();
  state.timers.set(job.name, timer);
}

/**
 * Lightweight, zero-dependency scheduler supporting daily `Europe/Madrid` wall-clock jobs
 * and clock-aligned repeating interval jobs. Guards against overlapping runs and cleans up on `stop()`.
 */
export function createDailyMadridScheduler(
  jobs: readonly ScheduledMadridJob[],
  options: DailyMadridSchedulerOptions = {},
): DailyMadridScheduler {
  const state: SchedulerRuntimeState = {
    now: options.now ?? (() => Date.now()),
    logger: options.logger,
    timers: new Map<string, ReturnType<typeof setTimeout>>(),
    running: new Set<string>(),
    stopped: true,
  };

  return {
    start() {
      if (!state.stopped) return;
      state.stopped = false;
      for (const job of jobs) {
        scheduleNextJobRun(job, state);
      }
    },
    stop() {
      state.stopped = true;
      for (const timer of state.timers.values()) {
        clearTimeout(timer);
      }
      state.timers.clear();
    },
    async runNow(name: string) {
      const job = jobs.find((j) => j.name === name);
      if (!job) {
        throw new Error(`Unknown scheduled job: ${name}`);
      }
      await executeScheduledJob(job, state);
    },
  };
}
