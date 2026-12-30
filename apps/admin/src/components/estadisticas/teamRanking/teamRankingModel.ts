import type { AdminStatisticsWorkerRankingRow } from "@in-and-out/domain";

export type TeamSortKey =
  | "estimatedRevenueEur"
  | "appointmentsCount"
  | "bookedHours"
  | "shiftHours"
  | "occupancyRatePct"
  | "eurPerShiftHour"
  | "eurPerHour"
  | "avgTicketEur"
  | "uniqueClients"
  | "onlineBookingRatePct";

export interface TeamTotals {
  count: number;
  revenue: number;
  appointments: number;
  bookedHours: number;
  shiftHours: number;
  occupancyRatePct: number | null;
  eurPerHour: number;
  eurPerShiftHour: number | null;
  maxEurPerShiftHour: number;
  maxEurPerHour: number;
  maxRevenue: number;
}

export interface SortableColumnDefinition {
  key: TeamSortKey;
  label: string;
  tooltip: string;
  cellClass: string;
}

export const TEAM_SORTABLE_COLUMNS: ReadonlyArray<SortableColumnDefinition> = [
  {
    key: "estimatedRevenueEur",
    label: "Ingresos est.",
    tooltip:
      "Suma del precio de catálogo de todos los tratamientos realizados en sus citas del periodo.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "appointmentsCount",
    label: "Citas",
    tooltip: "Número total de citas con clienta atendidas en el periodo.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "bookedHours",
    label: "H. Cabina",
    tooltip: "Total de horas reservadas en cabina durante el periodo.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "shiftHours",
    label: "H. Turno",
    tooltip:
      "Horas totales de turno en el periodo (fichajes reales o calendario previsto descontando pausas, bajas y festivos).",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "occupancyRatePct",
    label: "Ocupación",
    tooltip:
      "Porcentaje del turno ocupado con citas en cabina (horas reales en cabina ÷ horas de turno). Verde ≥75%, ámbar 50–74%, rojo <50%.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "eurPerShiftHour",
    label: "€/h Turno",
    tooltip:
      "Rentabilidad real por hora de turno (ingresos estimados ÷ horas de turno). Combina ocupación y valor de los tratamientos.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "eurPerHour",
    label: "€/h Cabina",
    tooltip: "Rentabilidad media por hora ocupada en cabina (ingresos estimados ÷ horas cabina).",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "avgTicketEur",
    label: "Ticket",
    tooltip: "Ingreso medio estimado por cita (ingresos estimados ÷ citas).",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "uniqueClients",
    label: "Clientas",
    tooltip: "Número de clientas distintas atendidas durante el periodo.",
    cellClass: "px-2 py-2 text-right",
  },
  {
    key: "onlineBookingRatePct",
    label: "Online",
    tooltip: "Porcentaje de sus citas reservadas online desde la web o app.",
    cellClass: "py-2 pl-2 text-right",
  },
];

export function rankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-[#56ab29] text-white";
  if (rank === 2) return "bg-stone-900 text-white";
  if (rank === 3) return "bg-stone-200 text-stone-800";
  return "bg-stone-100 text-stone-500";
}

export function occupancyBadgeClass(rate: number): string {
  if (rate >= 75) return "bg-emerald-50 text-emerald-700";
  if (rate >= 50) return "bg-amber-50 text-amber-800";
  return "bg-rose-50 text-rose-700";
}

export function compareWorkerRows(
  a: AdminStatisticsWorkerRankingRow,
  b: AdminStatisticsWorkerRankingRow,
  key: TeamSortKey,
  dir: "desc" | "asc",
): number {
  const valA = a[key];
  const valB = b[key];
  if (valA === null && valB === null) return a.label.localeCompare(b.label, "es");
  if (valA === null) return 1;
  if (valB === null) return -1;
  const factor = dir === "desc" ? -1 : 1;
  const diff = (valA - valB) * factor;
  return diff !== 0 ? diff : a.label.localeCompare(b.label, "es");
}

export function computeTeamTotals(
  list: ReadonlyArray<AdminStatisticsWorkerRankingRow>,
  teamOccupancyRatePct: number | null,
): TeamTotals {
  const revenue = list.reduce((sum, w) => sum + w.estimatedRevenueEur, 0);
  const appointments = list.reduce((sum, w) => sum + w.appointmentsCount, 0);
  const bookedHours = list.reduce((sum, w) => sum + w.bookedHours, 0);
  const shiftHours = list.reduce((sum, w) => sum + w.shiftHours, 0);
  const eurPerHour = bookedHours > 0 ? revenue / bookedHours : 0;
  const eurPerShiftHour = shiftHours > 0 ? revenue / shiftHours : null;
  const maxEurPerShiftHour = Math.max(0, ...list.map((w) => w.eurPerShiftHour ?? 0));
  const maxEurPerHour = Math.max(0, ...list.map((w) => w.eurPerHour));
  const maxRevenue = Math.max(1, ...list.map((w) => w.estimatedRevenueEur));

  return {
    count: list.length,
    revenue,
    appointments,
    bookedHours,
    shiftHours,
    occupancyRatePct: teamOccupancyRatePct,
    eurPerHour,
    eurPerShiftHour,
    maxEurPerShiftHour,
    maxEurPerHour,
    maxRevenue,
  };
}
