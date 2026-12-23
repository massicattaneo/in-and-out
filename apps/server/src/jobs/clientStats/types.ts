import type { CalendarDoc, ClientStats } from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { resolveDayCalendarSlots } from "../../repositories/booking.js";
import type { JobLogger } from "../dailyScheduler.js";

export const DAY_NOTE_PROCESS_ID = 96;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const YEAR_MS = 365 * DAY_MS;
export const RECENT_CENTER_WINDOW_DAYS = 90;
export const DEFAULT_BATCH_SIZE = 200;

export interface CenterCatalogEntry {
  id: string;
  index: number;
  physical: boolean;
  labelLower: string;
}

export interface WorkerCatalogEntry {
  id: string;
  index: number;
  isWaitingList: boolean;
}

export interface ClientVisitEvent {
  timestamp: number;
  dateStr: string;
  centerIndex?: number;
}

export interface ClientBookingEvent {
  timestamp: number;
  workerId: string;
  treatments: string[];
}

export interface ClientCashEvent {
  timestamp: number;
  amount: number;
}

export interface ComputedClientSnapshot {
  lastVisited?: number;
  lastVisitedCenterIndex?: number;
  stats: ClientStats;
}

export interface UpdateDailyClientStatsOptions {
  db: Db;
  logger?: JobLogger;
  nowMs?: number;
  dryRun?: boolean;
}

export interface UpdateDailyClientStatsResult {
  dateStr: string;
  clientsTouched: number;
  clientsUpdated: number;
  dryRun: boolean;
}

export interface BackfillClientStatsOptions {
  db: Db;
  logger?: JobLogger;
  nowMs?: number;
  batchSize?: number;
  limit?: number;
  dryRun?: boolean;
  onProgress?: (progress: {
    batchIndex: number;
    processed: number;
    total: number;
    updated: number;
  }) => void;
}

export interface BackfillClientStatsResult {
  totalCandidates: number;
  clientsProcessed: number;
  clientsUpdated: number;
  dryRun: boolean;
  durationMs: number;
}

export interface SharedStatsContext {
  calendars: CalendarDoc[];
  centerById: Map<string, CenterCatalogEntry>;
  physicalCenters: CenterCatalogEntry[];
  workerById: Map<string, WorkerCatalogEntry>;
  slotCache: Map<string, ReturnType<typeof resolveDayCalendarSlots>>;
}
