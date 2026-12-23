import {
  DESKTOP_BUY_EXPIRATION_MS,
  roundCurrency,
  type DesktopClientBonus,
  type DesktopClientBonusCreditTx,
  type DesktopClientBonusTreatmentItem,
  type DesktopClientOrder,
  type DesktopClientOrderActiveCartEntry,
  type DesktopClientOrderActiveTreatmentGroup,
  type DesktopClientOrderCartItem,
  type DesktopClientOrderGift,
} from "@in-and-out/domain";
import { getMadridDateParts } from "../booking.js";
import type { CatalogLookup } from "./catalogLookup.js";
import { asIdString, readFiniteNumber, readString } from "./clientRecordQueries.js";

interface BonusTreatmentTxRecord {
  treatmentId: string;
  created: number;
  centerId: string | null;
}

function readNullableCenterId(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function partitionBonusTransactions(rawTransactions: readonly unknown[]): {
  remainingTreatmentTxs: BonusTreatmentTxRecord[];
  creditTransactions: DesktopClientBonusCreditTx[];
} {
  const remainingTreatmentTxs: BonusTreatmentTxRecord[] = [];
  const creditTransactions: DesktopClientBonusCreditTx[] = [];

  for (const tx of rawTransactions) {
    if (!tx || typeof tx !== "object") continue;
    const row = tx as Record<string, unknown>;
    const created = typeof row.created === "number" ? row.created : 0;
    const centerId = readNullableCenterId(row.centerId);

    if (typeof row.treatmentId === "string") {
      remainingTreatmentTxs.push({ treatmentId: row.treatmentId, created, centerId });
    } else if (typeof row.amount === "number") {
      creditTransactions.push({
        amount: row.amount,
        note: readString(row.note),
        created,
        centerId,
      });
    }
  }

  return { remainingTreatmentTxs, creditTransactions };
}

function buildBonusTreatmentItems(params: {
  treatmentIds: readonly string[];
  remainingTreatmentTxs: BonusTreatmentTxRecord[];
  price: number;
  payed: number;
  lookup: CatalogLookup;
}): DesktopClientBonusTreatmentItem[] {
  const { treatmentIds, remainingTreatmentTxs, price, payed, lookup } = params;
  const sessionValue = treatmentIds.length > 0 ? price / treatmentIds.length : 0;

  return treatmentIds.map((treatmentId, index) => {
    const matchIdx = remainingTreatmentTxs.findIndex((tx) => tx.treatmentId === treatmentId);
    const matched = matchIdx !== -1 ? remainingTreatmentTxs.splice(matchIdx, 1)[0] : undefined;

    return {
      index,
      treatmentId,
      title: lookup.treatmentTitleById.get(treatmentId) ?? treatmentId,
      used: Boolean(matched),
      usedAt: matched ? matched.created : null,
      centerId: matched ? matched.centerId : null,
      unpaid: sessionValue * (index + 1) > payed,
    };
  });
}

export function mapBonusDocument(
  raw: Record<string, unknown>,
  lookup: CatalogLookup,
  todayDateStr: string,
  nowMs: number,
): DesktopClientBonus | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  const created = readFiniteNumber(raw.created);
  const price = readFiniteNumber(raw.price);
  const payed = readFiniteNumber(raw.payed);
  const credit = readFiniteNumber(raw.credit);
  const transactionId = readString(raw.transactionId).trim();
  const treatmentIds = Array.isArray(raw.treatments)
    ? raw.treatments.filter((item): item is string => typeof item === "string")
    : [];
  const rawTransactions = Array.isArray(raw.transactions) ? raw.transactions : [];
  const { remainingTreatmentTxs, creditTransactions } = partitionBonusTransactions(rawTransactions);

  const treatments = buildBonusTreatmentItems({
    treatmentIds,
    remainingTreatmentTxs,
    price,
    payed,
    lookup,
  });
  const remainingCredit = roundCurrency(
    credit + creditTransactions.reduce((sum, tx) => sum + tx.amount, 0),
  );
  const createdDateStr = created > 0 ? getMadridDateParts(created).dateStr : "";
  const title = readString(raw.title).trim() ? readString(raw.title) : "Bono de tratamientos";

  return {
    id,
    title,
    created,
    price: roundCurrency(price),
    payed: roundCurrency(payed),
    credit: roundCurrency(credit),
    finished: Boolean(raw.finished),
    expired: created > 0 && created <= nowMs - DESKTOP_BUY_EXPIRATION_MS,
    isCreditBonus: treatmentIds.length === 0,
    canDeleteWithCash:
      rawTransactions.length === 0 && createdDateStr === todayDateStr && Boolean(transactionId),
    remainingAmountToPay: Math.max(0, roundCurrency(price - payed)),
    remainingCredit,
    treatments,
    creditTransactions,
  };
}

function classifyOrderCartItem(
  itemId: string,
  lookup: CatalogLookup,
): { kind: DesktopClientOrderCartItem["kind"]; title: string } {
  const bonusCard = lookup.bonusCardById.get(itemId);
  if (bonusCard) return { kind: "bonusCard", title: bonusCard.title };

  const treatmentTitle = lookup.treatmentTitleById.get(itemId);
  if (treatmentTitle !== undefined) return { kind: "treatment", title: treatmentTitle };

  const productTitle = lookup.productTitleById.get(itemId);
  if (productTitle !== undefined) return { kind: "product", title: productTitle };

  return { kind: "unknown", title: itemId };
}

function mapOrderCartEntries(
  rawCart: readonly unknown[],
  lookup: CatalogLookup,
): {
  cartItems: DesktopClientOrderCartItem[];
  activeTreatmentGroups: DesktopClientOrderActiveTreatmentGroup[];
  activeBonusAndProductItems: DesktopClientOrderActiveCartEntry[];
} {
  const cartItems: DesktopClientOrderCartItem[] = [];
  const activeBonusAndProductItems: DesktopClientOrderActiveCartEntry[] = [];
  const treatmentCounts = new Map<
    string,
    { title: string; unusedCount: number; totalCount: number }
  >();

  rawCart.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const item = entry as Record<string, unknown>;
    const itemId = readString(item.id);
    if (!itemId) return;

    const used = Boolean(item.used);
    const timestamp = typeof item.timestamp === "number" ? item.timestamp : null;
    const { kind, title } = classifyOrderCartItem(itemId, lookup);

    cartItems.push({ id: itemId, title, kind, used, timestamp });

    if (kind === "treatment") {
      const group = treatmentCounts.get(itemId) ?? { title, unusedCount: 0, totalCount: 0 };
      group.totalCount += 1;
      if (!used) group.unusedCount += 1;
      treatmentCounts.set(itemId, group);
    } else if (kind === "bonusCard" || kind === "product") {
      activeBonusAndProductItems.push({ index, id: itemId, title, kind, used });
    }
  });

  const activeTreatmentGroups: DesktopClientOrderActiveTreatmentGroup[] = Array.from(
    treatmentCounts.entries(),
  ).map(([treatmentId, group]) => ({
    treatmentId,
    title: group.title,
    unusedCount: group.unusedCount,
    allUsed: group.unusedCount === 0,
  }));

  return { cartItems, activeTreatmentGroups, activeBonusAndProductItems };
}

function isOrderGiftUsed(giftCart: readonly unknown[], giftCredit: unknown): boolean {
  const allCartUsed = giftCart.every(
    (c) => c !== null && typeof c === "object" && Boolean((c as Record<string, unknown>).used),
  );
  if (giftCredit !== null && typeof giftCredit === "object") {
    return allCartUsed && Boolean((giftCredit as Record<string, unknown>).used);
  }
  return allCartUsed;
}

function readFirstCartTimestamp(giftCart: readonly unknown[]): number | null {
  const firstEntry = giftCart[0];
  if (!firstEntry || typeof firstEntry !== "object") return null;
  const timestamp = (firstEntry as Record<string, unknown>).timestamp;
  return typeof timestamp === "number" ? timestamp : null;
}

function mapOrderGiftEntry(
  entry: unknown,
  orderId: string,
  index: number,
): DesktopClientOrderGift | null {
  if (!entry || typeof entry !== "object") return null;
  const gift = entry as Record<string, unknown>;
  const giftCart = Array.isArray(gift.cart) ? gift.cart : [];

  return {
    id: typeof gift.id === "string" && gift.id ? gift.id : `${orderId}-gift-${index}`,
    name: readString(gift.name),
    amount: typeof gift.amount === "number" ? gift.amount : 0,
    used: isOrderGiftUsed(giftCart, gift.credit),
    usedAt: readFirstCartTimestamp(giftCart),
  };
}

function mapOrderSendTo(rawSendTo: unknown): DesktopClientOrder["sendTo"] {
  if (rawSendTo === null || typeof rawSendTo !== "object") return null;
  const sendTo = rawSendTo as Record<string, unknown>;
  return {
    name: readString(sendTo.name),
    address: readString(sendTo.address),
    city: readString(sendTo.city),
    cap: readString(sendTo.cap),
    tel: readString(sendTo.tel),
    isGift: Boolean(sendTo.isGift),
  };
}

export function mapOrderDocument(
  raw: Record<string, unknown>,
  lookup: CatalogLookup,
  nowMs: number,
): DesktopClientOrder | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  const payed = Boolean(raw.payed);
  const timestamp = readFiniteNumber(raw.timestamp);
  const amountEur = roundCurrency(readFiniteNumber(raw.amount) / 100);
  const rawCart = Array.isArray(raw.cart) ? raw.cart : [];
  const { cartItems, activeTreatmentGroups, activeBonusAndProductItems } = mapOrderCartEntries(
    rawCart,
    lookup,
  );

  const rawGifts = Array.isArray(raw.gifts) ? raw.gifts : [];
  const gifts = rawGifts
    .map((entry, index) => mapOrderGiftEntry(entry, id, index))
    .filter((item): item is DesktopClientOrderGift => item !== null);

  return {
    id,
    created: readString(raw.created),
    timestamp,
    amountEur,
    payed,
    expired: timestamp > 0 && timestamp <= nowMs - DESKTOP_BUY_EXPIRATION_MS,
    hasUnusedItems: payed && cartItems.some((c) => !c.used),
    sendTo: mapOrderSendTo(raw.sendTo),
    cartItems,
    gifts,
    activeTreatmentGroups,
    activeBonusAndProductItems,
  };
}
