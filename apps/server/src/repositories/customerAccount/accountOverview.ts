import {
  centsToEur,
  type AuthSessionUser,
  type CustomerAccountOverview,
  type CustomerBonusSummary,
  type CustomerBookingSummary,
  type CustomerOrderSummary,
  type DesktopClientBillDay,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import type { BillTokenService } from "../../pdf/billToken.js";
import type { OrderReceiptTokenService } from "../../pdf/orderReceiptToken.js";
import { buildSignedBillPdfDownloadPath, fetchDesktopClientBillDays } from "../desktopBills.js";
import { loadBookingDisplayContext, mapBookingDoc } from "./bookingDisplayContext.js";
import {
  buildBookingClientMatch,
  buildOrderClientMatch,
  cleanOptionalString,
  formatMadridDateStr,
} from "./customerIdentifiers.js";

interface OrderMappingOptions {
  orderReceiptTokens?: OrderReceiptTokenService;
  billTokens?: BillTokenService;
  clientId?: string | null;
  billDaysByDate?: Map<string, DesktopClientBillDay>;
}

function mapBonusDoc(doc: Document): CustomerBonusSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  const treatments = Array.isArray(doc.treatments)
    ? doc.treatments.filter((item): item is string => typeof item === "string")
    : [];
  const transactions = Array.isArray(doc.transactions) ? doc.transactions : [];
  const usedTreatments = transactions.filter(
    (tx) => typeof tx === "object" && tx !== null && "treatmentId" in tx,
  ).length;
  const totalTreatments = treatments.length;
  const remainingTreatments = Math.max(0, totalTreatments - usedTreatments);

  return {
    id,
    title: cleanOptionalString(doc.title) ?? "Bono de tratamientos",
    created: typeof doc.created === "number" ? doc.created : 0,
    credit: typeof doc.credit === "number" ? doc.credit : 0,
    finished: Boolean(doc.finished),
    totalTreatments,
    usedTreatments,
    remainingTreatments,
    treatments,
  };
}

function mapOrderGiftItem(gift: unknown, orderId: string, index: number) {
  if (typeof gift !== "object" || gift === null) return null;
  const parsedGift = gift as { id?: unknown; name?: unknown; amount?: unknown };
  const giftId =
    typeof parsedGift.id === "string" && parsedGift.id ? parsedGift.id : `${orderId}-${index}`;
  return {
    id: giftId,
    index,
    name: typeof parsedGift.name === "string" ? parsedGift.name : "",
    amount: typeof parsedGift.amount === "number" ? parsedGift.amount : 0,
  };
}

function mapOrderGifts(rawGifts: unknown, orderId: string) {
  if (!Array.isArray(rawGifts)) return [];
  return rawGifts
    .map((gift, index) => mapOrderGiftItem(gift, orderId, index))
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

function buildOrderInvoiceDownloadPath(
  billDay: DesktopClientBillDay,
  dateStr: string,
  options: OrderMappingOptions,
): string | null {
  if (!billDay.billNumber || !billDay.billInfo || !options.clientId || !options.billTokens) {
    return null;
  }
  const token = options.billTokens.signToken(options.clientId, dateStr);
  return buildSignedBillPdfDownloadPath(options.clientId, dateStr, token);
}

function resolveOrderInvoiceFields(
  payed: boolean,
  timestamp: number,
  options: OrderMappingOptions,
): Partial<CustomerOrderSummary> {
  if (!payed) return {};
  const dateStr = formatMadridDateStr(timestamp);
  if (!dateStr) return {};
  const matchingBillDay = options.billDaysByDate?.get(dateStr);
  if (!matchingBillDay) return {};

  return {
    canRequestInvoice: true,
    invoiceDateStr: dateStr,
    invoiceNumber: matchingBillDay.billNumber,
    invoiceDownloadPath: buildOrderInvoiceDownloadPath(matchingBillDay, dateStr, options),
  };
}

function mapOrderDoc(
  doc: Document,
  options: OrderMappingOptions = {},
): CustomerOrderSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  const payed = Boolean(doc.payed);
  const rawAmount = typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : 0;
  const timestamp = typeof doc.timestamp === "number" ? doc.timestamp : 0;
  const receiptFields =
    payed && options.orderReceiptTokens
      ? { receiptToken: options.orderReceiptTokens.signToken(id) }
      : {};

  return {
    id,
    amount: centsToEur(rawAmount),
    created: typeof doc.created === "string" ? doc.created : "",
    timestamp,
    payed,
    itemsCount: Array.isArray(doc.cart) ? doc.cart.length : 0,
    gifts: mapOrderGifts(doc.gifts, id),
    ...receiptFields,
    ...resolveOrderInvoiceFields(payed, timestamp, options),
  };
}

async function loadCustomerOverviewCollections(
  db: Db,
  params: {
    bookingFilter: Record<string, unknown> | null;
    orderFilter: Record<string, unknown> | null;
    legacyClientId: string | null;
    billTokens?: BillTokenService;
  },
) {
  return Promise.all([
    params.bookingFilter
      ? db.collection("bookings").find(params.bookingFilter).sort({ start: -1 }).limit(20).toArray()
      : Promise.resolve([]),
    params.legacyClientId
      ? db
          .collection("bonus")
          .find({ clientId: params.legacyClientId })
          .sort({ created: -1 })
          .limit(20)
          .toArray()
      : Promise.resolve([]),
    params.orderFilter
      ? db.collection("orders").find(params.orderFilter).sort({ timestamp: -1 }).limit(20).toArray()
      : Promise.resolve([]),
    params.legacyClientId && params.billTokens
      ? fetchDesktopClientBillDays(db, params.legacyClientId, {
          billTokens: params.billTokens,
        }).match(
          (res) => res,
          () => null,
        )
      : Promise.resolve(null),
  ]);
}

function indexBillDaysByDate(
  days: readonly DesktopClientBillDay[] | undefined,
): Map<string, DesktopClientBillDay> {
  const billDaysByDate = new Map<string, DesktopClientBillDay>();
  if (!days) return billDaysByDate;
  for (const day of days) {
    billDaysByDate.set(day.dateStr, day);
  }
  return billDaysByDate;
}

/** Fetches the authenticated customer's bookings, active/past bonus packs, and orders. */
export async function fetchCustomerAccountOverview(
  db: Db,
  customer: AuthSessionUser,
  options: {
    orderReceiptTokens?: OrderReceiptTokenService;
    billTokens?: BillTokenService;
  } = {},
): Promise<CustomerAccountOverview> {
  const legacyClientId = customer.emailVerified ? customer.legacyUserId : null;
  const [bookingDocs, bonusDocs, orderDocs, billDaysResult] = await loadCustomerOverviewCollections(
    db,
    {
      bookingFilter: buildBookingClientMatch(customer),
      orderFilter: buildOrderClientMatch(customer),
      legacyClientId,
      billTokens: options.billTokens,
    },
  );

  const billDaysByDate = indexBillDaysByDate(billDaysResult?.days);
  const displayContext = await loadBookingDisplayContext(db, bookingDocs, customer.preferredLocale);
  const qrSubject = customer.legacyUserId ?? customer.id;

  return {
    bookings: bookingDocs
      .map((doc) => mapBookingDoc(doc, displayContext))
      .filter((item): item is CustomerBookingSummary => item !== null),
    bonuses: bonusDocs
      .map(mapBonusDoc)
      .filter((item): item is CustomerBonusSummary => item !== null),
    orders: orderDocs
      .map((doc) =>
        mapOrderDoc(doc, {
          orderReceiptTokens: options.orderReceiptTokens,
          billTokens: options.billTokens,
          clientId: legacyClientId,
          billDaysByDate,
        }),
      )
      .filter((item): item is CustomerOrderSummary => item !== null),
    ...(options.orderReceiptTokens
      ? { qrToken: options.orderReceiptTokens.signToken(qrSubject) }
      : {}),
    ...(billDaysResult ? { lastBillInfo: billDaysResult.lastBillInfo } : {}),
  };
}
