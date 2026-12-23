import { formatThousands, sumCurrency, type DesktopCatalogFinderItem } from "@in-and-out/domain";
import type { ClientSaleModalConfig } from "../ClientSaleModal";
import {
  formatLongSpanishDate,
  formatShortSpanishDate,
  getMadridDateTimeParts,
} from "../cashDateUtils";

export type ClientTabKey =
  "bonos-activos" | "bonos-acabados" | "online" | "caja" | "historico-citas";

export const CLIENT_TABS: readonly { id: ClientTabKey; label: string }[] = [
  { id: "bonos-activos", label: "BONOS ACTIVOS" },
  { id: "bonos-acabados", label: "BONOS ACABADOS" },
  { id: "online", label: "ONLINE" },
  { id: "caja", label: "CAJA" },
  { id: "historico-citas", label: "HISTORICO CITAS" },
];

export function formatClientPhone(raw: string): string {
  return formatThousands(raw, " ");
}

const compactSpanishDateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatCompactSpanishDate(timestampMs: number | null): string {
  if (!timestampMs) return "—";
  return compactSpanishDateFormatter.format(new Date(timestampMs));
}

export function formatTimestampShort(timestampMs: number): string {
  return formatShortSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

export function formatTimestampLong(timestampMs: number): string {
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

export function formatUpcomingBookingWindow(startMs: number, endMs: number): string {
  const startParts = getMadridDateTimeParts(startMs);
  const endParts = getMadridDateTimeParts(endMs);
  return `${formatShortSpanishDate(startParts.dateStr)} · ${startParts.timeStr} - ${endParts.timeStr}`;
}

export function isCartCatalogItem(item: DesktopCatalogFinderItem): boolean {
  return item.type === "treatments" || item.type === "products";
}

export function buildCatalogSaleConfig(item: DesktopCatalogFinderItem): ClientSaleModalConfig {
  if (item.type === "promotions") {
    return {
      kind: "promo",
      title: item.label,
      price: item.price,
      cart: item.cart,
    };
  }
  if (item.credit > 0) {
    return {
      kind: "creditBonus",
      defaultTitle: item.label || "Tarjeta regalo",
    };
  }
  const expandedTreatments = item.treatments.flatMap((t) =>
    new Array<string>(t.quantity).fill(t.id),
  );
  return {
    kind: "bonusCard",
    title: item.label,
    price: item.price,
    cart: item.cart,
    treatments: expandedTreatments,
    customTitleEditable: false,
  };
}

export function buildCustomBonusSaleConfig(
  items: readonly DesktopCatalogFinderItem[],
): ClientSaleModalConfig {
  return {
    kind: "bonusCard",
    title: "Bono personalizado",
    price: sumCurrency(items.map((i) => i.price)),
    cart: items.map((i) => i.id),
    treatments: items.map((i) => i.id),
    customTitleEditable: true,
  };
}

export function buildCartSaleConfig(items: DesktopCatalogFinderItem[]): ClientSaleModalConfig {
  return {
    kind: "cart",
    items,
    totalPrice: sumCurrency(items.map((i) => i.price)),
  };
}
