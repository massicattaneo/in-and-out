import {
  addDaysToDateStr,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  roundCurrency,
} from "@in-and-out/domain";
import { madridLocalToUtcMs } from "../booking.js";

export const CASH_STARTING_DATE_MS = madridLocalToUtcMs("2021-10-12", 0);
export const HIGH_CASH_THRESHOLD_EUR = 1500;

export const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export type QuarterNumber = 1 | 2 | 3 | 4;

export interface DateMsRange {
  startMs: number;
  endMs: number;
}

export interface DashboardTimeframe {
  nowMs: number;
  todayDate: string;
  currentYear: number;
  currentMonth: number;
  currentDay: number;
  currentQuarter: QuarterNumber;
  todayRange: DateMsRange;
  lastWeekRange: DateMsRange;
  upcomingEndDate: string;
  prevYearStartMs: number;
  currentYearStartMs: number;
  currentYearEndMs: number;
}

export function round2(value: number): number {
  return roundCurrency(value);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDateStr(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function clampDateInYear(targetYear: number, month: number, day: number): string {
  const maxDay = daysInMonth(targetYear, month);
  return formatDateStr(targetYear, month, Math.min(day, maxDay));
}

export function getQuarterDateBounds(
  year: number,
  quarter: QuarterNumber,
): { startDate: string; endDate: string } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  return {
    startDate: formatDateStr(year, startMonth, 1),
    endDate: formatDateStr(year, endMonth, daysInMonth(year, endMonth)),
  };
}

export function buildDashboardTimeframe(nowMs: number): DashboardTimeframe {
  const todayParts = getAdminMadridParts(nowMs);
  const todayDate = todayParts.dateStr;
  const currentYear = todayParts.year;
  const currentMonth = todayParts.month;
  const currentDay = todayParts.day;
  const currentQuarter = (Math.floor((currentMonth - 1) / 3) + 1) as QuarterNumber;

  const todayRange = getMadridDateStartEndMs(todayDate);
  const lastWeekRange = getMadridDateStartEndMs(addDaysToDateStr(todayDate, -7));
  const upcomingEndDate = addDaysToDateStr(todayDate, 7);

  return {
    nowMs,
    todayDate,
    currentYear,
    currentMonth,
    currentDay,
    currentQuarter,
    todayRange,
    lastWeekRange,
    upcomingEndDate,
    prevYearStartMs: getMadridDateStartEndMs(`${currentYear - 1}-01-01`).startMs,
    currentYearStartMs: getMadridDateStartEndMs(`${currentYear}-01-01`).startMs,
    currentYearEndMs: getMadridDateStartEndMs(`${currentYear}-12-31`).endMs,
  };
}
