import { stripTrailingSlashes, type DesktopPendingOnlineGift } from "@in-and-out/domain";
import { formatLongSpanishDate, getMadridDateTimeParts } from "../cashDateUtils";

export function normalizeGiftSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function collectGiftSearchFields(gift: DesktopPendingOnlineGift): string[] {
  const buyerFields = gift.buyer
    ? [gift.buyer.name, gift.buyer.surname, gift.buyer.email]
    : ["", "", ""];
  const itemFields = gift.items.map((item) => `${item.type} ${item.title}`);
  return [gift.recipientName, gift.giftId, ...buyerFields, ...itemFields];
}

export function matchesGiftSearch(
  gift: DesktopPendingOnlineGift,
  normalizedQuery: string,
): boolean {
  return normalizeGiftSearch(collectGiftSearchFields(gift).join(" ")).includes(normalizedQuery);
}

export function formatGiftBuyerName(gift: DesktopPendingOnlineGift): string {
  if (!gift.buyer) return "Cliente desconocido";
  const full = `${gift.buyer.name} ${gift.buyer.surname}`.trim();
  return full || gift.buyer.email || "Cliente sin nombre";
}

export function formatGiftPurchaseDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function createGiftPdfQueryParams(gift: DesktopPendingOnlineGift): URLSearchParams {
  const params = new URLSearchParams();
  params.set("name", gift.recipientName);
  if (gift.creditAmountEur > 0) {
    params.set("credit", String(gift.creditAmountEur));
  }
  for (const id of gift.cartIds) {
    params.append("cart", id);
  }
  return params;
}

export function buildGiftPdfPreviewUrl(apiBaseUrl: string, gift: DesktopPendingOnlineGift): string {
  const params = createGiftPdfQueryParams(gift);
  const base = stripTrailingSlashes(apiBaseUrl);
  return `${base}/api/gift-pdf/${encodeURIComponent(gift.giftId)}?${params.toString()}`;
}

export function buildGiftPdfDownloadUrl(
  apiBaseUrl: string,
  gift: DesktopPendingOnlineGift,
): string {
  const params = createGiftPdfQueryParams(gift);
  params.set("download", "1");
  const base = stripTrailingSlashes(apiBaseUrl);
  return `${base}/api/gift-pdf/${encodeURIComponent(gift.giftId)}?${params.toString()}`;
}
