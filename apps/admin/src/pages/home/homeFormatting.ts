import {
  formatEur,
  type AdminDashboardAbsenceItem,
  type AdminDashboardAlerts,
} from "@in-and-out/domain";

const longDateFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

export function formatWholeEur(value: number): string {
  return formatEur(value, { decimals: 0 });
}

export function formatExactEur(value: number): string {
  return formatEur(value, { decimals: 2 });
}

export function formatShortDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-");
  if (!year || !month || !day) return dateStr;
  return `${day}/${month}/${year}`;
}

export function formatDayMonth(dateStr: string): string {
  const [, month, day] = dateStr.split("-");
  if (!month || !day) return dateStr;
  return `${day}/${month}`;
}

export function formatTodayHeading(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const formatted = longDateFormatter.format(new Date(Date.UTC(year, month - 1, day, 12, 0, 0)));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function hasOperationalAlerts(alerts: AdminDashboardAlerts): boolean {
  return (
    !alerts.bookingOnlineEnabled ||
    alerts.pendingProductOrdersCount > 0 ||
    alerts.highCashCentersCount > 0
  );
}

export function formatAbsenceTypeLabel(type: AdminDashboardAbsenceItem["type"]): string {
  switch (type) {
    case "holiday":
      return "Vacaciones";
    case "exception":
      return "Baja / Permiso";
    case "bankHoliday":
      return "Festivo";
    case "closure":
      return "Cierre";
  }
}
