import {
  stripTrailingSlashes,
  type AuthSessionUser,
  type CustomerAccountOverview,
  type CustomerBookingSummary,
  type CustomerOrderSummary,
} from "@in-and-out/domain";
import type { Locale } from "../i18n";

export type AccountTabId = "bookings" | "pastBookings" | "orders" | "profile";

export interface OrderDayInvoice {
  billNumber: string;
  downloadPath: string;
}

export interface OrderDayGroup {
  dateKey: string;
  dateLabel: string;
  orders: CustomerOrderSummary[];
  billableOrder: CustomerOrderSummary | null;
  invoice: OrderDayInvoice | null;
}

export const EMPTY_OVERVIEW: CustomerAccountOverview = {
  bookings: [],
  bonuses: [],
  orders: [],
};

const VALID_ACCOUNT_TABS: ReadonlySet<AccountTabId> = new Set([
  "bookings",
  "pastBookings",
  "orders",
  "profile",
]);

export function resolveAccountTab(raw: string): AccountTabId {
  return VALID_ACCOUNT_TABS.has(raw as AccountTabId) ? (raw as AccountTabId) : "bookings";
}

export function formatTimeOnly(timestamp: number, locale: Locale): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      timeStyle: "short",
      timeZone: "Europe/Madrid",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

export function formatMadridDayKey(timestamp: number): string {
  if (!timestamp) return "unknown";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "unknown";
  }
}

export function formatMadridDayLabel(timestamp: number, locale: Locale): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      dateStyle: "medium",
      timeZone: "Europe/Madrid",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

export function formatDateTime(timestamp: number, locale: Locale): string {
  if (!timestamp) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(timestamp));
  } catch {
    return String(timestamp);
  }
}

export function getBookingDurationMinutes(booking: CustomerBookingSummary): number {
  if (booking.end > booking.start) {
    return Math.round((booking.end - booking.start) / 60_000);
  }
  if (booking.duration > 0) {
    return booking.duration <= 12
      ? Math.round(booking.duration * 60)
      : Math.round(booking.duration);
  }
  return 0;
}

export function buildApiDownloadUrl(apiBaseUrl: string | undefined, path: string): string {
  const normalizedBase = stripTrailingSlashes(apiBaseUrl ?? "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export function buildUserSyncKey(user: AuthSessionUser): string {
  return [
    user.id,
    user.name,
    user.surname ?? "",
    user.phone ?? "",
    user.emailVerified ? "1" : "0",
    user.preferredLocale ?? "",
    user.notifications?.bookReminder ?? "",
    user.notifications?.promotions ?? "",
  ].join("|");
}

function applyOrderToDayGroup(group: OrderDayGroup, order: CustomerOrderSummary): void {
  group.orders.push(order);
  if (!group.billableOrder && order.payed && order.canRequestInvoice) {
    group.billableOrder = order;
  }
  if (!group.invoice && order.invoiceNumber && order.invoiceDownloadPath) {
    group.invoice = {
      billNumber: order.invoiceNumber,
      downloadPath: order.invoiceDownloadPath,
    };
  }
}

export function groupOrdersByMadridDay(
  orders: readonly CustomerOrderSummary[],
  localInvoices: Record<string, OrderDayInvoice>,
  locale: Locale,
): OrderDayGroup[] {
  const groups: OrderDayGroup[] = [];
  const byKey = new Map<string, OrderDayGroup>();

  for (const order of orders) {
    const dateKey = order.invoiceDateStr || formatMadridDayKey(order.timestamp);
    let group = byKey.get(dateKey);
    if (!group) {
      group = {
        dateKey,
        dateLabel: formatMadridDayLabel(order.timestamp, locale),
        orders: [],
        billableOrder: null,
        invoice: localInvoices[dateKey] ?? null,
      };
      byKey.set(dateKey, group);
      groups.push(group);
    }
    applyOrderToDayGroup(group, order);
  }

  return groups;
}
