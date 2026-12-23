import { ObjectId, type Document } from "mongodb";
import type { DocumentUpdateSpec, SanitizableCollection } from "./sanitizeTypes.js";

export interface CollectionSanitizerSpec {
  filter: Document;
  compute: (doc: Document) => DocumentUpdateSpec | null;
}

function getObjectIdTimestampMs(id: unknown, fallbackMs = Date.now()): number {
  if (id instanceof ObjectId) {
    return id.getTimestamp().getTime();
  }
  if (typeof id === "string" && ObjectId.isValid(id)) {
    return new ObjectId(id).getTimestamp().getTime();
  }
  return fallbackMs;
}

function buildUpdateSpec(
  set: Record<string, unknown>,
  unset: Record<string, "">,
): DocumentUpdateSpec | null {
  const hasSet = Object.keys(set).length > 0;
  const hasUnset = Object.keys(unset).length > 0;
  if (!hasSet && !hasUnset) return null;
  return {
    ...(hasSet ? { $set: set } : {}),
    ...(hasUnset ? { $unset: unset } : {}),
  };
}

function isInvalidNumber(value: unknown): boolean {
  return typeof value !== "number" || Number.isNaN(value);
}

function unsetNullFields(
  doc: Document,
  fields: readonly string[],
  unset: Record<string, "">,
): void {
  for (const field of fields) {
    if (doc[field] === null) {
      unset[field] = "";
    }
  }
}

function resolveOrderTimestamp(doc: Document): number {
  const parsedCreated = typeof doc.created === "string" ? Date.parse(doc.created) : Number.NaN;
  return Number.isFinite(parsedCreated) ? parsedCreated : getObjectIdTimestampMs(doc._id);
}

function normalizeOrderGiftFlag(doc: Document, set: Record<string, unknown>): void {
  const sendTo = doc.sendTo as Record<string, unknown> | undefined;
  if (!sendTo || typeof sendTo !== "object" || typeof sendTo.isGift !== "string") {
    return;
  }
  const parsed = Number(sendTo.isGift);
  set["sendTo.isGift"] = Number.isFinite(parsed) ? parsed : 0;
}

function normalizeBonusPrice(
  price: unknown,
  set: Record<string, unknown>,
  unset: Record<string, "">,
): void {
  if (typeof price !== "string") return;
  const trimmed = price.trim();
  if (!trimmed) {
    unset.price = "";
    return;
  }
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) {
    set.price = numeric;
  } else {
    unset.price = "";
  }
}

function normalizeBonusTransactions(transactions: unknown, set: Record<string, unknown>): void {
  if (!Array.isArray(transactions)) return;

  let txChanged = false;
  const nextTransactions = transactions.map((rawTx) => {
    if (!rawTx || typeof rawTx !== "object") return rawTx;
    const tx = rawTx as Record<string, unknown>;
    const isCreditTx = "amount" in tx || !("treatmentId" in tx);
    if (!isCreditTx) return rawTx;

    const nextTx: Record<string, unknown> = { ...tx };
    if (tx.amount === null || (typeof tx.amount === "number" && Number.isNaN(tx.amount))) {
      nextTx.amount = 0;
      txChanged = true;
    }
    if (typeof tx.note !== "string") {
      nextTx.note = "";
      txChanged = true;
    }
    return nextTx;
  });

  if (txChanged) {
    set.transactions = nextTransactions;
  }
}

/** Computes normalization updates for a `bookings` document, or null if already clean. */
export function computeBookingUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  if (typeof doc.summary === "number") {
    set.summary = String(doc.summary);
  }
  return buildUpdateSpec(set, {});
}

/** Computes normalization updates for a `bookings-logs` document, or null if already clean. */
export function computeBookingLogUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (doc.motivation === null) {
    unset.motivation = "";
  }
  const event = doc.event as Record<string, unknown> | undefined;
  if (event && typeof event === "object") {
    if (typeof event.summary === "number") {
      set["event.summary"] = String(event.summary);
    }
    if (event.clientId === null) {
      set["event.clientId"] = "";
    }
  }
  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `users` document, or null if already clean. */
export function computeUserUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (doc.deleted === null || doc.deleted === "false") {
    unset.deleted = "";
  } else if (doc.deleted === "true") {
    set.deleted = true;
  }

  if (doc.lang === null) {
    set.lang = "es";
  }
  if (doc._email === null) {
    unset._email = "";
  }
  if (isInvalidNumber(doc.created)) {
    set.created = getObjectIdTimestampMs(doc._id);
  }

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for an `orders` document, or null if already clean. */
export function computeOrderUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (isInvalidNumber(doc.amount)) {
    set.amount = 0;
  }
  if (isInvalidNumber(doc.timestamp)) {
    set.timestamp = resolveOrderTimestamp(doc);
  }
  unsetNullFields(doc, ["last4", "stripeId", "sabadellUserId"], unset);
  normalizeOrderGiftFlag(doc, set);

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `bonus` document, or null if already clean. */
export function computeBonusUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  normalizeBonusPrice(doc.price, set, unset);
  normalizeBonusTransactions(doc.transactions, set);

  return buildUpdateSpec(set, unset);
}

/** Computes normalization updates for a `cash` document, or null if already clean. */
export function computeCashUpdate(doc: Document): DocumentUpdateSpec | null {
  const set: Record<string, unknown> = {};

  if (typeof doc.billNumber === "number") {
    set.billNumber = String(doc.billNumber);
  }
  if (doc.clientId === undefined || doc.clientId === null) {
    set.clientId = "";
  }
  if (doc.amount === null || isInvalidNumber(doc.amount)) {
    set.amount = 0;
  }

  return buildUpdateSpec(set, {});
}

export const COLLECTION_SANITIZERS: Record<SanitizableCollection, CollectionSanitizerSpec> = {
  bookings: {
    filter: { summary: { $type: "number" } },
    compute: computeBookingUpdate,
  },
  "bookings-logs": {
    filter: {
      $or: [
        { motivation: { $type: 10 } },
        { "event.summary": { $type: "number" } },
        { "event.clientId": { $type: 10 } },
      ],
    },
    compute: computeBookingLogUpdate,
  },
  users: {
    filter: {
      $or: [
        { deleted: { $type: "string" } },
        { deleted: { $type: 10 } },
        { lang: { $type: 10 } },
        { _email: { $type: 10 } },
        { created: { $exists: false } },
      ],
    },
    compute: computeUserUpdate,
  },
  orders: {
    filter: {
      $or: [
        { amount: Number.NaN },
        { timestamp: { $exists: false } },
        { last4: { $type: 10 } },
        { stripeId: { $type: 10 } },
        { sabadellUserId: { $type: 10 } },
        { "sendTo.isGift": { $type: "string" } },
      ],
    },
    compute: computeOrderUpdate,
  },
  bonus: {
    filter: {
      $or: [
        { price: { $type: "string" } },
        { transactions: { $elemMatch: { amount: { $exists: true }, note: { $exists: false } } } },
        { transactions: { $elemMatch: { amount: { $type: 10 } } } },
      ],
    },
    compute: computeBonusUpdate,
  },
  cash: {
    filter: {
      $or: [
        { billNumber: { $type: "number" } },
        { clientId: { $exists: false } },
        { clientId: { $type: 10 } },
        { amount: { $type: 10 } },
      ],
    },
    compute: computeCashUpdate,
  },
};
