import {
  apiError,
  calendarDocSchema,
  DESKTOP_BUY_EXPIRATION_MS,
  DESKTOP_REACTIVATE_SESSION_CODE,
  desktopCatalogFinderResponseSchema,
  desktopClientWorkspaceResponseSchema,
  publicBonusSchema,
  type ApiError,
  type CalendarDoc,
  type DesktopBonusCompletePayInput,
  type DesktopBonusReactivateSessionInput,
  type DesktopBonusSessionMutationInput,
  type DesktopBonusUseCreditInput,
  type DesktopCatalogFinderItem,
  type DesktopCatalogFinderResponse,
  type DesktopClientBonus,
  type DesktopClientBonusCreditTx,
  type DesktopClientBonusTreatmentItem,
  type DesktopClientBookingItem,
  type DesktopClientCashItem,
  type DesktopClientOrder,
  type DesktopClientOrderActiveCartEntry,
  type DesktopClientOrderActiveTreatmentGroup,
  type DesktopClientOrderCartItem,
  type DesktopClientOrderGift,
  type DesktopClientPurchaseCartInput,
  type DesktopClientSellBonusInput,
  type DesktopClientWorkspaceResponse,
  type DesktopOrderCartItemActionInput,
  type DesktopOrderGiftToClientInput,
  type DesktopOrderTreatmentActionInput,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import { getMadridDateParts, resolveDayCalendarSlots } from "./booking.js";
import { fetchActivePhysicalCenters } from "./centers.js";
import { resolveDesktopAllowedCenters } from "./desktopAuth.js";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function buildFieldIdMatch(field: string, id: string): Record<string, unknown> {
  const trimmed = id.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ [field]: trimmed }, { [field]: new ObjectId(trimmed) }] };
  }
  return { [field]: trimmed };
}

function resolveActorCenterId(
  desktopUser: DesktopUser,
  editableCenters: readonly { id: LegacyCenterId }[],
  explicitCenterId?: LegacyCenterId,
): LegacyCenterId {
  if (explicitCenterId && editableCenters.some((c) => c.id === explicitCenterId)) {
    return explicitCenterId;
  }
  if (desktopUser.kind === "center") {
    return desktopUser.id as LegacyCenterId;
  }
  return editableCenters[0]?.id ?? "salitre";
}

function normalizeCashType(value: unknown): DesktopClientCashItem["type"] {
  if (value === "tarjeta" || value === "efectivo" || value === "stripe" || value === "sabadell") {
    return value;
  }
  return "efectivo";
}

interface CatalogLookup {
  treatmentTitleById: Map<string, string>;
  treatmentPriceById: Map<string, number>;
  productTitleById: Map<string, string>;
  bonusCardById: Map<
    string,
    {
      id: string;
      title: string;
      price: number;
      credit: number;
      treatments: Array<{ id: string; quantity: number }>;
    }
  >;
}

function buildCatalogLookup(
  rawTreatments: readonly Record<string, unknown>[],
  rawProducts: readonly Record<string, unknown>[],
  rawBonusCards: readonly Record<string, unknown>[],
): CatalogLookup {
  const treatmentTitleById = new Map<string, string>();
  const treatmentPriceById = new Map<string, number>();
  for (const row of rawTreatments) {
    if (typeof row.id === "string") {
      if (typeof row.title === "string") treatmentTitleById.set(row.id, row.title);
      if (typeof row.price === "number" && Number.isFinite(row.price)) {
        treatmentPriceById.set(row.id, row.price);
      }
    }
  }

  const productTitleById = new Map<string, string>();
  for (const row of rawProducts) {
    if (typeof row.id === "string" && typeof row.title === "string") {
      productTitleById.set(row.id, row.title);
    }
  }

  const bonusCardById = new Map<
    string,
    {
      id: string;
      title: string;
      price: number;
      credit: number;
      treatments: Array<{ id: string; quantity: number }>;
    }
  >();
  for (const row of rawBonusCards) {
    if (typeof row.id !== "string") continue;
    const treatments = Array.isArray(row.treatments)
      ? row.treatments
          .map((entry) => {
            if (!entry || typeof entry !== "object") return null;
            const e = entry as Record<string, unknown>;
            if (typeof e.id !== "string" || typeof e.quantity !== "number") return null;
            return { id: e.id, quantity: e.quantity };
          })
          .filter((item): item is { id: string; quantity: number } => item !== null)
      : [];
    bonusCardById.set(row.id, {
      id: row.id,
      title: typeof row.title === "string" ? row.title : row.id,
      price: typeof row.price === "number" ? row.price : 0,
      credit: typeof row.credit === "number" ? row.credit : 0,
      treatments,
    });
  }

  return { treatmentTitleById, treatmentPriceById, productTitleById, bonusCardById };
}

function mapBonusDocument(
  raw: Record<string, unknown>,
  lookup: CatalogLookup,
  todayDateStr: string,
  nowMs: number,
): DesktopClientBonus | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  const created = typeof raw.created === "number" && Number.isFinite(raw.created) ? raw.created : 0;
  const price = typeof raw.price === "number" && Number.isFinite(raw.price) ? raw.price : 0;
  const payed = typeof raw.payed === "number" && Number.isFinite(raw.payed) ? raw.payed : 0;
  const credit = typeof raw.credit === "number" && Number.isFinite(raw.credit) ? raw.credit : 0;
  const finished = Boolean(raw.finished);
  const transactionId = typeof raw.transactionId === "string" ? raw.transactionId.trim() : "";

  const treatmentIds = Array.isArray(raw.treatments)
    ? raw.treatments.filter((item): item is string => typeof item === "string")
    : [];
  const rawTransactions = Array.isArray(raw.transactions) ? raw.transactions : [];

  const remainingTreatmentTxs: Array<{
    treatmentId: string;
    created: number;
    centerId: string | null;
  }> = [];
  const creditTransactions: DesktopClientBonusCreditTx[] = [];

  for (const tx of rawTransactions) {
    if (!tx || typeof tx !== "object") continue;
    const row = tx as Record<string, unknown>;
    if (typeof row.treatmentId === "string") {
      remainingTreatmentTxs.push({
        treatmentId: row.treatmentId,
        created: typeof row.created === "number" ? row.created : 0,
        centerId: typeof row.centerId === "string" && row.centerId ? row.centerId : null,
      });
    } else if (typeof row.amount === "number") {
      creditTransactions.push({
        amount: row.amount,
        note: typeof row.note === "string" ? row.note : "",
        created: typeof row.created === "number" ? row.created : 0,
        centerId: typeof row.centerId === "string" && row.centerId ? row.centerId : null,
      });
    }
  }

  const sessionValue = treatmentIds.length > 0 ? price / treatmentIds.length : 0;
  const treatments: DesktopClientBonusTreatmentItem[] = [];

  treatmentIds.forEach((treatmentId, index) => {
    const matchIdx = remainingTreatmentTxs.findIndex((tx) => tx.treatmentId === treatmentId);
    const matched = matchIdx !== -1 ? remainingTreatmentTxs.splice(matchIdx, 1)[0] : undefined;
    const unpaid = sessionValue * (index + 1) > payed;
    treatments.push({
      index,
      treatmentId,
      title: lookup.treatmentTitleById.get(treatmentId) ?? treatmentId,
      used: Boolean(matched),
      usedAt: matched ? matched.created : null,
      centerId: matched ? matched.centerId : null,
      unpaid,
    });
  });

  const remainingCredit = roundCurrency(
    credit + creditTransactions.reduce((sum, tx) => sum + tx.amount, 0),
  );
  const createdDateStr = created > 0 ? getMadridDateParts(created).dateStr : "";

  return {
    id,
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "Bono de tratamientos",
    created,
    price: roundCurrency(price),
    payed: roundCurrency(payed),
    credit: roundCurrency(credit),
    finished,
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

function mapOrderDocument(
  raw: Record<string, unknown>,
  lookup: CatalogLookup,
  nowMs: number,
): DesktopClientOrder | null {
  const id = asIdString(raw._id);
  if (!id) return null;

  const payed = Boolean(raw.payed);
  const timestamp =
    typeof raw.timestamp === "number" && Number.isFinite(raw.timestamp) ? raw.timestamp : 0;
  const rawAmount = typeof raw.amount === "number" && Number.isFinite(raw.amount) ? raw.amount : 0;
  const amountEur = roundCurrency(rawAmount / 100);
  const rawCart = Array.isArray(raw.cart) ? raw.cart : [];

  const cartItems: DesktopClientOrderCartItem[] = [];
  const activeBonusAndProductItems: DesktopClientOrderActiveCartEntry[] = [];
  const treatmentCounts = new Map<
    string,
    { title: string; unusedCount: number; totalCount: number }
  >();

  rawCart.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const item = entry as Record<string, unknown>;
    const itemId = typeof item.id === "string" ? item.id : "";
    if (!itemId) return;
    const used = Boolean(item.used);
    const ts = typeof item.timestamp === "number" ? item.timestamp : null;

    const bonusCard = lookup.bonusCardById.get(itemId);
    const trtTitle = lookup.treatmentTitleById.get(itemId);
    const prodTitle = lookup.productTitleById.get(itemId);

    const kind: DesktopClientOrderCartItem["kind"] = bonusCard
      ? "bonusCard"
      : trtTitle !== undefined
        ? "treatment"
        : prodTitle !== undefined
          ? "product"
          : "unknown";
    const title = bonusCard?.title ?? trtTitle ?? prodTitle ?? itemId;

    cartItems.push({ id: itemId, title, kind, used, timestamp: ts });

    if (kind === "treatment") {
      const group = treatmentCounts.get(itemId) ?? { title, unusedCount: 0, totalCount: 0 };
      group.totalCount += 1;
      if (!used) group.unusedCount += 1;
      treatmentCounts.set(itemId, group);
    } else if (kind === "bonusCard" || kind === "product") {
      activeBonusAndProductItems.push({
        index,
        id: itemId,
        title,
        kind,
        used,
      });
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

  const rawGifts = Array.isArray(raw.gifts) ? raw.gifts : [];
  const gifts: DesktopClientOrderGift[] = [];
  rawGifts.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const g = entry as Record<string, unknown>;
    const gCart = Array.isArray(g.cart) ? g.cart : [];
    const gCredit =
      g.credit !== null && typeof g.credit === "object"
        ? (g.credit as Record<string, unknown>)
        : null;
    const allCartUsed = gCart.every(
      (c) => c !== null && typeof c === "object" && Boolean((c as Record<string, unknown>).used),
    );
    const creditUsed = gCredit ? Boolean(gCredit.used) : true;
    const firstCartTs =
      gCart[0] && typeof gCart[0] === "object"
        ? (gCart[0] as Record<string, unknown>).timestamp
        : null;

    gifts.push({
      id: typeof g.id === "string" && g.id ? g.id : `${id}-gift-${index}`,
      name: typeof g.name === "string" ? g.name : "",
      amount: typeof g.amount === "number" ? g.amount : 0,
      used: allCartUsed && creditUsed,
      usedAt: typeof firstCartTs === "number" ? firstCartTs : null,
    });
  });

  const rawSendTo =
    raw.sendTo !== null && typeof raw.sendTo === "object"
      ? (raw.sendTo as Record<string, unknown>)
      : null;

  return {
    id,
    created: typeof raw.created === "string" ? raw.created : "",
    timestamp,
    amountEur,
    payed,
    expired: timestamp > 0 && timestamp <= nowMs - DESKTOP_BUY_EXPIRATION_MS,
    hasUnusedItems: payed && cartItems.some((c) => !c.used),
    sendTo: rawSendTo
      ? {
          name: typeof rawSendTo.name === "string" ? rawSendTo.name : "",
          address: typeof rawSendTo.address === "string" ? rawSendTo.address : "",
          city: typeof rawSendTo.city === "string" ? rawSendTo.city : "",
          cap: typeof rawSendTo.cap === "string" ? rawSendTo.cap : "",
          tel: typeof rawSendTo.tel === "string" ? rawSendTo.tel : "",
          isGift: Boolean(rawSendTo.isGift),
        }
      : null,
    cartItems,
    gifts,
    activeTreatmentGroups,
    activeBonusAndProductItems,
  };
}

/** Fetches bonuses, orders, cash movements, and bookings for `/clientes/:id`. */
export async function fetchDesktopClientWorkspace(
  db: Db,
  desktopUser: DesktopUser,
  clientId: string,
  nowMs = Date.now(),
): Promise<DesktopClientWorkspaceResponse | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const clientDoc = await db.collection("users").findOne(buildMongoIdFilter(trimmed));
  if (!clientDoc) return null;

  const resolvedClientId = asIdString((clientDoc as Record<string, unknown>)._id) || trimmed;
  const clientIdMatch = buildFieldIdMatch("clientId", resolvedClientId);
  const orderUserMatch = buildFieldIdMatch("userId", resolvedClientId);

  const [
    rawBonuses,
    rawOrders,
    rawCash,
    rawBookings,
    rawTreatments,
    rawProducts,
    rawBonusCards,
    rawWorkers,
    allPhysicalCenters,
    rawCalendars,
  ] = await Promise.all([
    db.collection("bonus").find(clientIdMatch).sort({ created: -1 }).toArray(),
    db.collection("orders").find(orderUserMatch).sort({ timestamp: -1 }).toArray(),
    db.collection("cash").find(clientIdMatch).sort({ date: -1 }).toArray(),
    db.collection("bookings").find(clientIdMatch).sort({ start: -1 }).toArray(),
    db.collection("treatments").find({}).toArray(),
    db.collection("products").find({}).toArray(),
    db.collection("bonusCards").find({}).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    fetchActivePhysicalCenters(db),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);

  const lookup = buildCatalogLookup(
    rawTreatments as Record<string, unknown>[],
    rawProducts as Record<string, unknown>[],
    rawBonusCards as Record<string, unknown>[],
  );
  const todayDateStr = getMadridDateParts(nowMs).dateStr;

  const bonuses = rawBonuses
    .map((doc) => mapBonusDocument(doc as Record<string, unknown>, lookup, todayDateStr, nowMs))
    .filter((item): item is DesktopClientBonus => item !== null)
    .sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? 1 : -1;
      return b.created - a.created;
    });

  const orders = rawOrders
    .map((doc) => mapOrderDocument(doc as Record<string, unknown>, lookup, nowMs))
    .filter((item): item is DesktopClientOrder => item !== null && item.payed)
    .sort((a, b) => b.timestamp - a.timestamp);

  const cash: DesktopClientCashItem[] = [];
  for (const raw of rawCash) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    const date = typeof row.date === "number" && Number.isFinite(row.date) ? row.date : Number.NaN;
    if (!id || !Number.isFinite(date)) continue;
    cash.push({
      id,
      amount: typeof row.amount === "number" && Number.isFinite(row.amount) ? row.amount : 0,
      date,
      description: typeof row.description === "string" ? row.description : "",
      type: normalizeCashType(row.type),
      user: typeof row.user === "string" ? row.user : "",
      cart: Array.isArray(row.cart)
        ? row.cart.filter((item): item is string => typeof item === "string")
        : [],
      isToday: getMadridDateParts(date).dateStr === todayDateStr,
    });
  }
  cash.sort((a, b) => b.date - a.date);

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const daySlotsCache = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  const workerById = new Map<string, { index: number; label: string; fullName: string }>();
  for (const raw of rawWorkers) {
    const w = raw as Record<string, unknown>;
    if (typeof w.id !== "string") continue;
    workerById.set(w.id, {
      index: typeof w.index === "number" ? w.index : -1,
      label: typeof w.label === "string" ? w.label : "",
      fullName: typeof w.fullName === "string" ? w.fullName : "",
    });
  }
  const centerLabelByIndex = new Map<number, string>(
    allPhysicalCenters.map((c) => [c.index, c.label]),
  );

  const bookings: DesktopClientBookingItem[] = [];
  for (const raw of rawBookings) {
    const row = raw as Record<string, unknown>;
    const id = asIdString(row._id);
    const start =
      typeof row.start === "number" && Number.isFinite(row.start) ? row.start : Number.NaN;
    const end = typeof row.end === "number" && Number.isFinite(row.end) ? row.end : start;
    if (!id || !Number.isFinite(start)) continue;

    const workerId = typeof row.workerId === "string" ? row.workerId : "";
    const worker = workerById.get(workerId);
    const dateStr = getMadridDateParts(start).dateStr;
    let slots = daySlotsCache.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      daySlotsCache.set(dateStr, slots);
    }
    const slot = worker ? slots.find((s) => s.workerIndex === worker.index) : undefined;
    const centerLabel = slot ? (centerLabelByIndex.get(slot.centerIndex) ?? "") : "";

    const rawSummary =
      typeof row.summary === "string" ? row.summary.replace(/\n/g, " ").trim() : "";
    const trtIds = Array.isArray(row.treatments)
      ? row.treatments.filter((t): t is string => typeof t === "string")
      : [];
    const trtTitles = trtIds
      .map((tid) => lookup.treatmentTitleById.get(tid))
      .filter((t): t is string => Boolean(t));
    const summary =
      rawSummary ||
      trtTitles.join(", ") ||
      (typeof row.label === "string" ? row.label : "") ||
      "Sin descripción";

    bookings.push({
      id,
      start,
      end,
      summary,
      centerLabel,
      workerLabel: worker?.label ?? "",
      workerFullName: worker?.fullName || worker?.label || "",
      isFuture: start > nowMs,
    });
  }
  bookings.sort((a, b) => b.start - a.start);

  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);
  const editableCenters =
    allowedCenters.length === 0
      ? allPhysicalCenters.map((c) => ({ id: c.id as LegacyCenterId, label: c.label }))
      : allPhysicalCenters
          .filter((c) => allowedCenters.includes(c.id))
          .map((c) => ({ id: c.id as LegacyCenterId, label: c.label }));

  return desktopClientWorkspaceResponseSchema.parse({
    clientId: resolvedClientId,
    bonuses,
    orders,
    cash,
    bookings,
    editableCenters,
    isMultipleCenter: allowedCenters.length === 0 || allowedCenters.length > 1,
  });
}

async function resolveEditableCenterList(db: Db, desktopUser: DesktopUser) {
  const allPhysical = await fetchActivePhysicalCenters(db);
  const allowed = resolveDesktopAllowedCenters(desktopUser);
  const visible =
    allowed.length === 0 ? allPhysical : allPhysical.filter((c) => allowed.includes(c.id));
  return visible.map((c) => ({ id: c.id as LegacyCenterId, label: c.label }));
}

/** Consumes one session of `treatmentId` on an active treatment bonus. */
export function useDesktopBonusSession(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusSessionMutationInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load bonus",
  ).andThen(([doc, editableCenters]) => {
    if (!doc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }
    const row = doc as Record<string, unknown>;
    const treatments = Array.isArray(row.treatments)
      ? row.treatments.filter((t): t is string => typeof t === "string")
      : [];
    const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];

    const totalForTreatment = treatments.filter((t) => t === input.treatmentId).length;
    const usedForTreatment = transactions.filter(
      (tx) =>
        tx !== null &&
        typeof tx === "object" &&
        (tx as Record<string, unknown>).treatmentId === input.treatmentId,
    ).length;

    if (totalForTreatment === 0 || usedForTreatment >= totalForTreatment) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No quedan sesiones disponibles para este tratamiento",
          service: "desktop-clients",
        }),
      );
    }

    const centerId = resolveActorCenterId(desktopUser, editableCenters);
    transactions.push({
      treatmentId: input.treatmentId,
      created: nowMs,
      centerId,
    });
    const finished = transactions.length >= treatments.length;

    return fromMongoPromise(
      db
        .collection("bonus")
        .updateOne(buildMongoIdFilter(input.bonusId), { $set: { transactions, finished } })
        .then(() => ({ ok: true as const })),
      "Failed to update bonus session",
    );
  });
}

/** Reactivates the most recently used session of `treatmentId` on a non-finished bonus. */
export function reactivateDesktopBonusSession(
  db: Db,
  input: DesktopBonusReactivateSessionInput,
): ResultAsync<{ ok: true }, ApiError> {
  if (input.code.trim() !== DESKTOP_REACTIVATE_SESSION_CODE) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Código de reactivación incorrecto",
        service: "desktop-clients",
      }),
    );
  }

  return fromMongoPromise(
    db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
    "Failed to load bonus",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }
    const row = doc as Record<string, unknown>;
    if (row.finished) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No se pueden reactivar sesiones en un bono acabado",
          service: "desktop-clients",
        }),
      );
    }

    const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];
    let removeIdx = -1;
    for (let i = transactions.length - 1; i >= 0; i -= 1) {
      const tx = transactions[i];
      if (
        tx !== null &&
        typeof tx === "object" &&
        (tx as Record<string, unknown>).treatmentId === input.treatmentId
      ) {
        removeIdx = i;
        break;
      }
    }

    if (removeIdx === -1) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No hay sesiones usadas para reactivar",
          service: "desktop-clients",
        }),
      );
    }

    transactions.splice(removeIdx, 1);

    return fromMongoPromise(
      db
        .collection("bonus")
        .updateOne(buildMongoIdFilter(input.bonusId), {
          $set: { transactions, finished: false },
        })
        .then(() => ({ ok: true as const })),
      "Failed to reactivate bonus session",
    );
  });
}

/** Deducts credit from a credit bonus (`UTILIZAR BONO`). */
export function useDesktopBonusCredit(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusUseCreditInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load credit bonus",
  ).andThen(([doc, editableCenters]) => {
    if (!doc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }
    const row = doc as Record<string, unknown>;
    const treatments = Array.isArray(row.treatments) ? row.treatments : [];
    if (treatments.length > 0 || row.finished) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Este bono no permite descuentos de crédito",
          service: "desktop-clients",
        }),
      );
    }

    const credit = typeof row.credit === "number" ? row.credit : 0;
    const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];
    const currentRest =
      credit +
      transactions.reduce((sum, tx) => {
        if (
          tx &&
          typeof tx === "object" &&
          typeof (tx as Record<string, unknown>).amount === "number"
        ) {
          return sum + Number((tx as Record<string, unknown>).amount);
        }
        return sum;
      }, 0);

    const delta = -roundCurrency(input.amount);
    const centerId = resolveActorCenterId(desktopUser, editableCenters);
    transactions.push({
      amount: delta,
      note: input.note.trim(),
      created: nowMs,
      centerId,
    });

    const finished = roundCurrency(currentRest + delta) <= 0;

    return fromMongoPromise(
      db
        .collection("bonus")
        .updateOne(buildMongoIdFilter(input.bonusId), {
          $set: { transactions, finished },
        })
        .then(() => ({ ok: true as const })),
      "Failed to use bonus credit",
    );
  });
}

/** Records a partial/final cash payment for an unpaid bonus (`TERMINAR DE PAGAR`). */
export function completeDesktopBonusPayment(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusCompletePayInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load bonus",
  ).andThen(([doc, editableCenters]) => {
    if (!doc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }
    const row = doc as Record<string, unknown>;
    const title = typeof row.title === "string" ? row.title : "Bono";
    const payed = typeof row.payed === "number" ? row.payed : 0;
    const existingTxId = typeof row.transactionId === "string" ? row.transactionId.trim() : "";
    const clientIdRaw = row.clientId;
    const centerId = resolveActorCenterId(desktopUser, editableCenters, input.centerId);
    const cashId = new ObjectId();
    const amount = roundCurrency(input.amount);

    return fromMongoPromise(
      (async () => {
        await db.collection("cash").insertOne({
          _id: cashId,
          amount,
          clientId: clientIdRaw ?? "",
          date: nowMs,
          type: input.type,
          user: centerId,
          description: `PAGO PARTE BONO ${title}`,
          cart: [],
        });

        const nextTransactionId = existingTxId
          ? `${existingTxId},${cashId.toHexString()}`
          : cashId.toHexString();

        await db.collection("bonus").updateOne(buildMongoIdFilter(input.bonusId), {
          $set: {
            payed: roundCurrency(payed + amount),
            transactionId: nextTransactionId,
          },
        });
        return { ok: true as const };
      })(),
      "Failed to complete bonus payment",
    );
  });
}

/** Deletes a same-day unused bonus along with its linked `cash` records (`ELIMINAR BONO Y CAJA`). */
export function deleteDesktopBonusWithCash(
  db: Db,
  bonusId: string,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("bonus").findOne(buildMongoIdFilter(bonusId)),
    "Failed to load bonus",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }
    const row = doc as Record<string, unknown>;
    const transactions = Array.isArray(row.transactions) ? row.transactions : [];
    const created = typeof row.created === "number" ? row.created : 0;
    const transactionId = typeof row.transactionId === "string" ? row.transactionId.trim() : "";
    const todayStr = getMadridDateParts(nowMs).dateStr;
    const createdStr = created > 0 ? getMadridDateParts(created).dateStr : "";

    if (transactions.length > 0 || createdStr !== todayStr || !transactionId) {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "Solo se puede eliminar un bono creado hoy sin usos y con caja asociada",
          service: "desktop-clients",
        }),
      );
    }

    const cashIds = transactionId
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return fromMongoPromise(
      (async () => {
        for (const cashId of cashIds) {
          await db.collection("cash").deleteOne(buildMongoIdFilter(cashId));
        }
        await db.collection("bonus").deleteOne(buildMongoIdFilter(bonusId));
        return { ok: true as const };
      })(),
      "Failed to delete bonus and linked cash entries",
    );
  });
}

/** Marks a single unused treatment in an online order as used (`USAR`). */
export function useDesktopOrderTreatment(
  db: Db,
  input: DesktopOrderTreatmentActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const row = doc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];

    const target = cart.find(
      (c) =>
        c !== null &&
        typeof c === "object" &&
        (c as Record<string, unknown>).id === input.treatmentId &&
        !(c as Record<string, unknown>).used,
    ) as Record<string, unknown> | undefined;

    if (!target) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No hay sesiones disponibles para usar en este pedido",
          service: "desktop-clients",
        }),
      );
    }

    target.used = true;
    target.timestamp = nowMs;

    return fromMongoPromise(
      db
        .collection("orders")
        .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } })
        .then(() => ({ ok: true as const })),
      "Failed to mark online treatment as used",
    );
  });
}

/** Converts multiple unused treatment items in an online order into a client bonus (`CONVERTIR EN BONO`). */
export function convertDesktopOrderTreatmentsToBonus(
  db: Db,
  input: DesktopOrderTreatmentActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("treatments").findOne({ id: input.treatmentId }),
      db
        .collection("bonusCards")
        .find({ deleted: { $ne: true } })
        .toArray(),
    ]),
    "Failed to load online order",
  ).andThen(([doc, rawTreatment, rawBonusCards]) => {
    if (!doc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const row = doc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];

    let count = 0;
    for (const entry of cart) {
      if (
        entry !== null &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>).id === input.treatmentId &&
        !(entry as Record<string, unknown>).used
      ) {
        (entry as Record<string, unknown>).used = true;
        (entry as Record<string, unknown>).timestamp = nowMs;
        count += 1;
      }
    }

    if (count === 0) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No hay tratamientos pendientes para convertir",
          service: "desktop-clients",
        }),
      );
    }

    const trt = rawTreatment as Record<string, unknown> | null;
    const title = typeof trt?.title === "string" ? trt.title : input.treatmentId;
    const unitPrice = typeof trt?.price === "number" && Number.isFinite(trt.price) ? trt.price : 0;

    const activeBundles = rawBonusCards
      .map((b) => publicBonusSchema.safeParse(b))
      .filter((p) => p.success)
      .map((p) => p.data);
    const pricing = calculateBonusBundlePricing(
      [{ id: input.treatmentId, unitPrice, quantity: count }],
      activeBundles,
    );
    const createdMs =
      typeof row.timestamp === "number" && Number.isFinite(row.timestamp) ? row.timestamp : nowMs;
    const clientId = asIdString(row.userId);

    return fromMongoPromise(
      (async () => {
        await db
          .collection("orders")
          .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } });
        await db.collection("bonus").insertOne({
          _id: new ObjectId(),
          clientId,
          created: createdMs,
          price: pricing.finalTotal,
          credit: 0,
          payed: pricing.finalTotal,
          finished: false,
          title: `${count} ${title}`,
          transactionId: "",
          orderId: asIdString(row._id) || input.orderId,
          transactions: [],
          treatments: new Array<string>(count).fill(input.treatmentId),
        });
        return { ok: true as const };
      })(),
      "Failed to convert online treatments to bonus",
    );
  });
}

/** Converts a bonus card item in an online order into an active client bonus (`CONVERTIR EN BONO`). */
export function convertDesktopOrderBonusCard(
  db: Db,
  input: DesktopOrderCartItemActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("bonusCards").find({}).toArray(),
    ]),
    "Failed to load online order",
  ).andThen(([doc, rawBonusCards]) => {
    if (!doc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const row = doc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];

    const entry = cart[input.cartIndex] as Record<string, unknown> | undefined;
    if (!entry || entry.used || typeof entry.id !== "string") {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Este bono online ya fue utilizado o no existe",
          service: "desktop-clients",
        }),
      );
    }

    const bonusCard = (rawBonusCards as Record<string, unknown>[]).find((b) => b.id === entry.id);
    if (!bonusCard) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Tarjeta bono no encontrada",
          service: "desktop-clients",
        }),
      );
    }

    entry.used = true;
    entry.timestamp = nowMs;

    const credit = typeof bonusCard.credit === "number" ? bonusCard.credit : 0;
    const price = typeof bonusCard.price === "number" ? bonusCard.price : 0;
    const title = typeof bonusCard.title === "string" ? bonusCard.title : entry.id;
    const expandedTreatments = Array.isArray(bonusCard.treatments)
      ? bonusCard.treatments.flatMap((t) => {
          if (!t || typeof t !== "object") return [];
          const tr = t as Record<string, unknown>;
          if (typeof tr.id !== "string" || typeof tr.quantity !== "number") return [];
          return new Array<string>(Math.max(0, Math.trunc(tr.quantity))).fill(tr.id);
        })
      : [];

    const createdMs =
      typeof row.timestamp === "number" && Number.isFinite(row.timestamp) ? row.timestamp : nowMs;
    const clientId = asIdString(row.userId);

    return fromMongoPromise(
      (async () => {
        await db
          .collection("orders")
          .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } });
        await db.collection("bonus").insertOne({
          _id: new ObjectId(),
          clientId,
          created: createdMs,
          price,
          credit,
          payed: price,
          finished: false,
          title,
          transactionId: "",
          orderId: asIdString(row._id) || input.orderId,
          transactions: [],
          treatments: credit > 0 ? [] : expandedTreatments,
        });
        return { ok: true as const };
      })(),
      "Failed to convert online bonus card",
    );
  });
}

/** Converts an online bonus item as a gift for another client (`REGALAR A CLIENTE`). */
export function giftDesktopOrderItemToClient(
  db: Db,
  input: DesktopOrderGiftToClientInput,
  nowMs = Date.now(),
): ResultAsync<{ recipientClientId: string }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("users").findOne(buildMongoIdFilter(input.targetClientId)),
      db.collection("bonusCards").find({}).toArray(),
    ]),
    "Failed to load order gift transfer data",
  ).andThen(([orderDoc, targetDoc, rawBonusCards]) => {
    if (!orderDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    if (!targetDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente destinatario no encontrado",
          service: "desktop-clients",
        }),
      );
    }

    const row = orderDoc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];
    const entry = cart[input.cartIndex] as Record<string, unknown> | undefined;
    if (!entry || entry.used || typeof entry.id !== "string") {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "El artículo ya fue utilizado o no existe",
          service: "desktop-clients",
        }),
      );
    }

    const bonusCard = (rawBonusCards as Record<string, unknown>[]).find((b) => b.id === entry.id);
    if (!bonusCard) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Bono no encontrado", service: "desktop-clients" }),
      );
    }

    entry.used = true;
    entry.timestamp = nowMs;

    const buyerId = asIdString(row.userId);
    const recipientId =
      asIdString((targetDoc as Record<string, unknown>)._id) || input.targetClientId;
    const credit = typeof bonusCard.credit === "number" ? bonusCard.credit : 0;
    const price = typeof bonusCard.price === "number" ? bonusCard.price : 0;
    const expandedTreatments = Array.isArray(bonusCard.treatments)
      ? bonusCard.treatments.flatMap((t) => {
          if (!t || typeof t !== "object") return [];
          const tr = t as Record<string, unknown>;
          if (typeof tr.id !== "string" || typeof tr.quantity !== "number") return [];
          return new Array<string>(Math.max(0, Math.trunc(tr.quantity))).fill(tr.id);
        })
      : [];
    const createdMs =
      typeof row.timestamp === "number" && Number.isFinite(row.timestamp) ? row.timestamp : nowMs;
    const orderIdStr = asIdString(row._id) || input.orderId;

    return fromMongoPromise(
      (async () => {
        const buyerDoc = buyerId
          ? ((await db.collection("users").findOne(buildMongoIdFilter(buyerId))) as Record<
              string,
              unknown
            > | null)
          : null;
        const buyerName = [
          typeof buyerDoc?.name === "string" ? buyerDoc.name.trim() : "",
          typeof buyerDoc?.surname === "string" ? buyerDoc.surname.trim() : "",
        ]
          .filter(Boolean)
          .join(" ");
        const bonusTitle = `REGALO DESDE ${buyerName || "CLIENTE"}`;

        await db
          .collection("orders")
          .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } });
        await db.collection("bonus").insertOne({
          _id: new ObjectId(),
          clientId: recipientId,
          created: createdMs,
          price,
          credit,
          payed: price,
          finished: false,
          title: credit > 0 ? `TARJETA ${bonusTitle}` : bonusTitle,
          transactionId: orderIdStr,
          orderId: orderIdStr,
          transactions: [],
          treatments: credit > 0 ? [] : expandedTreatments,
        });

        return { recipientClientId: recipientId };
      })(),
      "Failed to gift online bonus to client",
    );
  });
}

/** Marks a product item in an online order as sent/delivered (`ENVIAR EL PRODUCTO`). */
export function markDesktopOrderProductSent(
  db: Db,
  input: DesktopOrderCartItemActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const row = doc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];
    const entry = cart[input.cartIndex] as Record<string, unknown> | undefined;
    if (!entry || entry.used) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "El producto ya fue enviado o no existe",
          service: "desktop-clients",
        }),
      );
    }

    entry.used = true;
    entry.timestamp = nowMs;

    return fromMongoPromise(
      db
        .collection("orders")
        .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } })
        .then(() => ({ ok: true as const })),
      "Failed to mark product as sent",
    );
  });
}

const FINDER_TYPE_PRIORITY: Record<DesktopCatalogFinderItem["type"], number> = {
  promotions: 1,
  bonusCards: 2,
  treatments: 3,
  products: 4,
};

/** Fetches non-deleted promotions, bonusCards, treatments, and products for the right Finder sidebar. */
export async function fetchDesktopCatalogFinder(
  db: Db,
  nowMs = Date.now(),
): Promise<DesktopCatalogFinderResponse> {
  const [rawPromotions, rawBonusCards, rawTreatments, rawProducts] = await Promise.all([
    db
      .collection("promotions")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("bonusCards")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("products")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const itemPriceById = new Map<string, number>();
  for (const row of [...rawTreatments, ...rawProducts, ...rawBonusCards]) {
    const r = row as Record<string, unknown>;
    if (typeof r.id === "string" && typeof r.price === "number" && Number.isFinite(r.price)) {
      itemPriceById.set(r.id, r.price);
    }
  }

  const items: DesktopCatalogFinderItem[] = [];

  for (const raw of rawPromotions) {
    const promo = raw as Record<string, unknown>;
    const id = typeof promo.id === "string" ? promo.id : "";
    const title = typeof promo.title === "string" ? promo.title : "";
    const from = typeof promo.from === "number" ? promo.from : 0;
    const to = typeof promo.to === "number" ? promo.to : 0;
    if (!id || !title || to < nowMs) continue;

    const discounts = Array.isArray(promo.discounts)
      ? promo.discounts.filter(
          (d): d is Record<string, unknown> => d !== null && typeof d === "object",
        )
      : [];

    const andDiscounts = discounts.filter((d) => d.operator === "and");
    if (andDiscounts.length > 0) {
      const cart: string[] = [];
      let total = 0;
      for (const d of andDiscounts) {
        const targetId = typeof d.id === "string" ? d.id : "";
        const qty = typeof d.quantity === "number" && d.quantity > 0 ? Math.trunc(d.quantity) : 1;
        const mult =
          typeof d.multiplier === "number" && Number.isFinite(d.multiplier) ? d.multiplier : 1;
        if (!targetId) continue;
        for (let i = 0; i < qty; i += 1) cart.push(targetId);
        total += (itemPriceById.get(targetId) ?? 0) * mult * qty;
      }
      if (cart.length > 0) {
        items.push({
          key: id,
          id,
          type: "promotions",
          label: title,
          price: roundCurrency(total),
          cart,
          active: true,
          canBookOnline: false,
          available: true,
          quantity: "",
          credit: 0,
          treatments: [],
          promoFrom: from,
          promoTo: to,
          disabled: false,
        });
      }
    }

    const orDiscounts = discounts.filter((d) => d.operator === "or");
    for (const d of orDiscounts) {
      const targetId = typeof d.id === "string" ? d.id : "";
      if (!targetId) continue;
      const mult =
        typeof d.multiplier === "number" && Number.isFinite(d.multiplier) ? d.multiplier : 1;
      const price = roundCurrency((itemPriceById.get(targetId) ?? 0) * mult);
      items.push({
        key: `${id}-${targetId}`,
        id,
        type: "promotions",
        label: title,
        price,
        cart: [targetId],
        active: true,
        canBookOnline: false,
        available: true,
        quantity: "",
        credit: 0,
        treatments: [],
        promoFrom: from,
        promoTo: to,
        disabled: false,
      });
    }
  }

  for (const raw of rawBonusCards) {
    const card = raw as Record<string, unknown>;
    const id = typeof card.id === "string" ? card.id : "";
    const title = typeof card.title === "string" ? card.title : "";
    if (!id || !title) continue;
    const price = typeof card.price === "number" && Number.isFinite(card.price) ? card.price : 0;
    const credit =
      typeof card.credit === "number" && Number.isFinite(card.credit) ? card.credit : 0;
    const treatments = Array.isArray(card.treatments)
      ? card.treatments
          .map((t) => {
            if (!t || typeof t !== "object") return null;
            const tr = t as Record<string, unknown>;
            if (typeof tr.id !== "string" || typeof tr.quantity !== "number" || tr.quantity <= 0) {
              return null;
            }
            return { id: tr.id, quantity: Math.trunc(tr.quantity) };
          })
          .filter((x): x is { id: string; quantity: number } => x !== null)
      : [];

    items.push({
      key: id,
      id,
      type: "bonusCards",
      label: title,
      price: roundCurrency(price),
      cart: [id],
      active: true,
      canBookOnline: false,
      available: true,
      quantity: "",
      credit: roundCurrency(credit),
      treatments,
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }

  for (const raw of rawTreatments) {
    const trt = raw as Record<string, unknown>;
    const id = typeof trt.id === "string" ? trt.id : "";
    const title = typeof trt.title === "string" ? trt.title : "";
    const type = typeof trt.type === "string" ? trt.type : "";
    if (!id || !title) continue;
    const price = typeof trt.price === "number" && Number.isFinite(trt.price) ? trt.price : 0;
    items.push({
      key: id,
      id,
      type: "treatments",
      label: type ? `${type}: ${title}` : title,
      price: roundCurrency(price),
      cart: [id],
      active: Boolean(trt.active),
      canBookOnline: Boolean(trt.canBookOnline),
      available: true,
      quantity: "",
      credit: 0,
      treatments: [],
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }

  for (const raw of rawProducts) {
    const prod = raw as Record<string, unknown>;
    const id = typeof prod.id === "string" ? prod.id : "";
    const title = typeof prod.title === "string" ? prod.title : "";
    if (!id || !title) continue;
    const price = typeof prod.price === "number" && Number.isFinite(prod.price) ? prod.price : 0;
    items.push({
      key: id,
      id,
      type: "products",
      label: title,
      price: roundCurrency(price),
      cart: [id],
      active: true,
      canBookOnline: false,
      available: Boolean(prod.available),
      quantity: typeof prod.quantity === "string" ? prod.quantity : "",
      credit: 0,
      treatments: [],
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }

  items.sort((a, b) => {
    const pa = FINDER_TYPE_PRIORITY[a.type];
    const pb = FINDER_TYPE_PRIORITY[b.type];
    if (pa !== pb) return pa - pb;
    if (a.type === "promotions" && b.type === "promotions") {
      return (b.promoFrom ?? 0) - (a.promoFrom ?? 0);
    }
    return a.label.localeCompare(b.label, "es");
  });

  return desktopCatalogFinderResponseSchema.parse({ items });
}

/** Completes a treatment/product cart purchase for a client (`CONFIRMA COMPRA`). */
export function purchaseDesktopClientCart(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientPurchaseCartInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(input.clientId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to verify client",
  ).andThen(([clientDoc, editableCenters]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const resolvedClientId = (clientDoc as Record<string, unknown>)._id ?? input.clientId;
    const centerId = resolveActorCenterId(desktopUser, editableCenters, input.centerId);
    const amount = roundCurrency(input.amount);

    return fromMongoPromise(
      db
        .collection("cash")
        .insertOne({
          _id: new ObjectId(),
          amount,
          clientId: resolvedClientId,
          date: nowMs,
          type: input.type,
          user: centerId,
          description: `${input.description.trim()} (${amount.toFixed(2)} Euro)`,
          cart: input.cart,
        })
        .then(() => ({ ok: true as const })),
      "Failed to record cart purchase",
    );
  });
}

/** Sells a bonus card, credit gift card, custom bonus, or promotion bonus to a client. */
export function sellDesktopClientBonus(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientSellBonusInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(input.clientId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to verify client",
  ).andThen(([clientDoc, editableCenters]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-clients",
        }),
      );
    }
    const resolvedClientId = (clientDoc as Record<string, unknown>)._id ?? input.clientId;
    const centerId = resolveActorCenterId(desktopUser, editableCenters, input.centerId);
    const amount = roundCurrency(input.amount);
    const price = roundCurrency(input.price);
    const credit = roundCurrency(input.credit);
    const cashId = new ObjectId();

    return fromMongoPromise(
      (async () => {
        await db.collection("cash").insertOne({
          _id: cashId,
          amount,
          clientId: resolvedClientId,
          date: nowMs,
          type: input.type,
          user: centerId,
          description: input.cashDescription.trim(),
          cart: input.cart,
        });

        await db.collection("bonus").insertOne({
          _id: new ObjectId(),
          clientId: asIdString(resolvedClientId) || input.clientId,
          created: nowMs,
          credit,
          payed: amount,
          price,
          finished: false,
          title: input.title.trim(),
          transactionId: cashId.toHexString(),
          transactions: [],
          treatments: credit > 0 ? [] : input.treatments,
        });
        return { ok: true as const };
      })(),
      "Failed to sell client bonus",
    );
  });
}
