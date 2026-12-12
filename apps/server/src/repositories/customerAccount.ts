import {
  apiError,
  calendarDocSchema,
  centerDocSchema,
  deleteCustomerAccountResponseSchema,
  legacyUserDocSchema,
  requestCustomerOrderInvoiceResponseSchema,
  type ApiError,
  type AuthSessionUser,
  type CalendarDoc,
  type CustomerAccountOverview,
  type CustomerBonusSummary,
  type CustomerBookingSummary,
  type CustomerOrderSummary,
  type DeleteCustomerAccountResponse,
  type DesktopClientBillDay,
  type LegacyUserDoc,
  type RequestCustomerOrderInvoiceInput,
  type RequestCustomerOrderInvoiceResponse,
  type UpdateCustomerProfileInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { buildAccountDeletedEmailMessage, type AuthMailer } from "../auth/mailer.js";
import type { BillTokenService } from "../pdf/billToken.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import { getMadridDateParts, resolveDayCalendarSlots } from "./booking.js";
import {
  buildSignedBillPdfPath,
  fetchDesktopClientBillDays,
  saveDesktopClientBill,
  sendDesktopClientBillEmail,
} from "./desktopBills.js";
import { syncNewsletterSubscriberFromProfile } from "./newsletter.js";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  if (ObjectId.isValid(trimmed)) {
    return {
      $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed }, { id: trimmed }],
    };
  }
  return {
    $or: [{ _id: trimmed }, { id: trimmed }],
  };
}

function parseLocale(value: unknown): "es" | "en" | null {
  if (value === "es" || value === "en") return value;
  return null;
}

function parseRole(value: unknown): "customer" | "worker" | "admin" {
  if (value === "worker" || value === "admin" || value === "customer") return value;
  return "customer";
}

function cleanOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Finds an active (non-deleted) legacy customer in the `users` collection by email. */
export async function findLegacyUserByEmail(db: Db, email: string): Promise<LegacyUserDoc | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const caseInsensitive = new RegExp(`^${escapeRegex(normalized)}$`, "i");
  const doc = await db.collection("users").findOne({
    deleted: { $ne: true },
    $or: [{ email: normalized }, { email: caseInsensitive }, { _email: normalized }],
  });
  if (!doc) return null;

  const parsed = legacyUserDocSchema.safeParse(doc);
  return parsed.success ? parsed.data : null;
}

/** Finds a legacy customer in the `users` collection by `_id`. */
export async function findLegacyUserById(db: Db, id: string): Promise<LegacyUserDoc | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  const filter = ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };

  const doc = await db.collection("users").findOne(filter);
  if (!doc) return null;

  const parsed = legacyUserDocSchema.safeParse(doc);
  return parsed.success ? parsed.data : null;
}

/** Computes profile enrichment values from a legacy `users` document. */
export function buildLegacyEnrichment(
  legacy: LegacyUserDoc,
  current: {
    name?: string | null;
    surname?: string | null;
    phone?: string | null;
    preferredLocale?: string | null;
  },
) {
  const legacyFullName = [legacy.name, legacy.surname]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");

  const currentName = current.name?.trim() ?? "";
  const shouldUseLegacyName = !currentName || currentName.includes("@");

  return {
    legacyUserId: legacy._id,
    name: shouldUseLegacyName ? legacyFullName || legacy.name || currentName : currentName,
    surname: cleanOptionalString(current.surname) ?? cleanOptionalString(legacy.surname),
    phone: cleanOptionalString(current.phone) ?? cleanOptionalString(legacy.tel),
    preferredLocale: parseLocale(current.preferredLocale) ?? parseLocale(legacy.lang) ?? "es",
  };
}

export interface RawSessionUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified?: boolean;
  image?: string | null;
  role?: unknown;
  surname?: unknown;
  phone?: unknown;
  legacyUserId?: unknown;
  preferredLocale?: unknown;
}

/**
 * Resolves the enriched customer session user, automatically linking a verified Better Auth user
 * to their matching legacy `users._id` record on first access.
 */
export async function resolveAuthenticatedCustomer(
  db: Db,
  sessionUser: RawSessionUser,
): Promise<AuthSessionUser> {
  const userCollection = db.collection("user");
  const dbUser = await userCollection.findOne(buildMongoIdFilter(sessionUser.id));

  const email = normalizeEmail(sessionUser.email);
  const emailVerified = Boolean(dbUser?.emailVerified ?? sessionUser.emailVerified);
  let legacyUserId = cleanOptionalString(dbUser?.legacyUserId ?? sessionUser.legacyUserId);
  let surname = cleanOptionalString(dbUser?.surname ?? sessionUser.surname);
  let phone = cleanOptionalString(dbUser?.phone ?? sessionUser.phone);
  let preferredLocale = parseLocale(dbUser?.preferredLocale ?? sessionUser.preferredLocale) ?? null;
  let name =
    cleanOptionalString(dbUser?.name ?? sessionUser.name) ?? email.split("@")[0] ?? "Cliente";

  let legacyDoc: LegacyUserDoc | null = null;
  if (emailVerified) {
    if (legacyUserId) {
      legacyDoc = await findLegacyUserById(db, legacyUserId);
    } else {
      legacyDoc = await findLegacyUserByEmail(db, email);
    }

    if (legacyDoc) {
      const enriched = buildLegacyEnrichment(legacyDoc, {
        name,
        surname,
        phone,
        preferredLocale,
      });
      const needsUpdate =
        legacyUserId !== enriched.legacyUserId ||
        surname !== enriched.surname ||
        phone !== enriched.phone ||
        preferredLocale !== enriched.preferredLocale ||
        name !== enriched.name;

      legacyUserId = enriched.legacyUserId;
      surname = enriched.surname;
      phone = enriched.phone;
      preferredLocale = enriched.preferredLocale;
      name = enriched.name;

      if (needsUpdate && dbUser) {
        await userCollection.updateOne(buildMongoIdFilter(sessionUser.id), {
          $set: {
            legacyUserId,
            surname: surname ?? "",
            phone: phone ?? "",
            preferredLocale,
            name,
          },
        });
      }
    }
  }

  return {
    id: sessionUser.id,
    email,
    name,
    surname,
    phone,
    emailVerified,
    image: cleanOptionalString(dbUser?.image ?? sessionUser.image),
    role: parseRole(dbUser?.role ?? sessionUser.role),
    legacyUserId: emailVerified ? legacyUserId : null,
    preferredLocale,
    notifications: legacyDoc?.notifications ?? null,
  };
}

/** Updates customer profile fields on both Better Auth `user` and linked legacy `users`. */
export async function updateCustomerProfile(
  db: Db,
  sessionUser: RawSessionUser,
  input: UpdateCustomerProfileInput,
): Promise<AuthSessionUser> {
  const current = await resolveAuthenticatedCustomer(db, sessionUser);
  const nextName = input.name.trim();
  const nextSurname = input.surname?.trim() ?? current.surname ?? "";
  const nextPhone = input.phone?.trim() ?? current.phone ?? "";
  const nextLocale = input.preferredLocale ?? current.preferredLocale ?? "es";

  await db.collection("user").updateOne(buildMongoIdFilter(sessionUser.id), {
    $set: {
      name: nextName,
      surname: nextSurname,
      phone: nextPhone,
      preferredLocale: nextLocale,
      updatedAt: new Date(),
    },
  });

  if (current.legacyUserId) {
    const legacyFilter = ObjectId.isValid(current.legacyUserId)
      ? {
          $or: [
            { _id: new ObjectId(current.legacyUserId) },
            { _id: current.legacyUserId as unknown as ObjectId },
          ],
        }
      : { _id: current.legacyUserId as unknown as ObjectId };

    const legacySet: Record<string, unknown> = {
      name: nextName,
      surname: nextSurname,
      tel: nextPhone,
      lang: nextLocale,
    };
    if (input.notifications) {
      legacySet.notifications = input.notifications;
    }

    await db.collection("users").updateOne(legacyFilter, { $set: legacySet });
  }

  if (input.notifications && current.email) {
    await syncNewsletterSubscriberFromProfile(db, {
      email: current.email,
      promotionsPref: input.notifications.promotions,
      locale: nextLocale,
      legacyUserId: current.legacyUserId ?? null,
    });
  }

  return {
    ...current,
    name: nextName,
    surname: nextSurname || null,
    phone: nextPhone || null,
    preferredLocale: nextLocale,
    notifications: input.notifications ?? current.notifications,
  };
}

export function buildBookingClientMatch(customer: AuthSessionUser): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const clauses: Record<string, unknown>[] = [{ email: customer.email }];
  if (customer.legacyUserId) {
    clauses.push({ clientId: customer.legacyUserId });
  }
  return clauses.length === 1 ? clauses[0]! : { $or: clauses };
}

function buildOrderClientMatch(customer: AuthSessionUser): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const clauses: Record<string, unknown>[] = [{ email: customer.email }];
  if (customer.legacyUserId) {
    clauses.push({ userId: customer.legacyUserId });
    if (ObjectId.isValid(customer.legacyUserId)) {
      clauses.push({ userId: new ObjectId(customer.legacyUserId) });
    }
  }
  return { $or: clauses };
}

function resolveBookingDurationMinutes(doc: Document): number {
  const start = typeof doc.start === "number" ? doc.start : 0;
  const end = typeof doc.end === "number" ? doc.end : 0;
  if (start > 0 && end > start) {
    return Math.round((end - start) / 60_000);
  }
  if (typeof doc.duration === "number" && Number.isFinite(doc.duration) && doc.duration > 0) {
    // Legacy bookings persist `duration` in hours (e.g. 0.25 = 15 min, 1 = 60 min).
    return Math.round(doc.duration * 60);
  }
  return 0;
}

export interface BookingDisplayContext {
  treatmentTitleById?: ReadonlyMap<string, string>;
  processTreatmentsById?: ReadonlyMap<number, readonly string[]>;
  workerById?: ReadonlyMap<string, { label: string; index: number }>;
  centerLabelByIndex?: ReadonlyMap<number, string>;
  calendars?: readonly CalendarDoc[];
}

export async function loadBookingDisplayContext(
  db: Db,
  bookingDocs: readonly Document[],
  preferredLocale?: "es" | "en" | null,
): Promise<BookingDisplayContext> {
  if (bookingDocs.length === 0) return {};

  const safeFetch = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };

  const [rawTreatments, rawProcesses, rawWorkers, rawCenters, rawCalendars] = await Promise.all([
    safeFetch(
      () =>
        db
          .collection("treatments")
          .find(
            { deleted: { $ne: true } },
            { projection: { id: 1, title: 1, translations: 1 } },
          )
          .toArray(),
      [],
    ),
    safeFetch(
      () =>
        db
          .collection("processes")
          .find({ deleted: { $ne: true } }, { projection: { processId: 1, treatments: 1 } })
          .toArray(),
      [],
    ),
    safeFetch(
      () =>
        db
          .collection("workers")
          .find({ deleted: { $ne: true } }, { projection: { id: 1, index: 1, label: 1 } })
          .toArray(),
      [],
    ),
    safeFetch(
      () => db.collection("centers").find({ closed: false, physical: true }).toArray(),
      [],
    ),
    safeFetch(() => db.collection("calendars").find({}).sort({ from: -1 }).toArray(), []),
  ]);

  const treatmentTitleById = new Map<string, string>();
  for (const raw of rawTreatments) {
    const id = typeof raw.id === "string" ? raw.id : "";
    if (!id) continue;
    const enTitle =
      preferredLocale === "en" &&
      raw.translations &&
      typeof raw.translations === "object" &&
      "en" in raw.translations &&
      raw.translations.en &&
      typeof raw.translations.en === "object" &&
      typeof (raw.translations.en as { title?: unknown }).title === "string"
        ? (raw.translations.en as { title: string }).title.trim()
        : "";
    const title = enTitle || (typeof raw.title === "string" ? raw.title.trim() : "");
    if (title) treatmentTitleById.set(id, title);
  }

  const processTreatmentsById = new Map<number, readonly string[]>();
  for (const raw of rawProcesses) {
    if (typeof raw.processId === "number" && Array.isArray(raw.treatments)) {
      processTreatmentsById.set(
        raw.processId,
        raw.treatments.filter((t): t is string => typeof t === "string"),
      );
    }
  }

  const workerById = new Map<string, { label: string; index: number }>();
  for (const raw of rawWorkers) {
    if (typeof raw.id === "string" && typeof raw.label === "string") {
      workerById.set(raw.id, {
        label: raw.label.trim(),
        index: typeof raw.index === "number" ? raw.index : -1,
      });
    }
  }

  const centerLabelByIndex = new Map<number, string>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) {
      centerLabelByIndex.set(parsed.data.index, parsed.data.label);
    } else if (typeof raw.index === "number" && typeof raw.label === "string") {
      centerLabelByIndex.set(raw.index, raw.label);
    }
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }

  return {
    treatmentTitleById,
    processTreatmentsById,
    workerById,
    centerLabelByIndex,
    calendars,
  };
}

export function mapBookingDoc(
  doc: Document,
  ctx: BookingDisplayContext = {},
): CustomerBookingSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  const workerId = typeof doc.workerId === "string" ? doc.workerId.trim() : "";
  let workerName: string | null = null;
  if (doc.worker && typeof doc.worker === "object" && "label" in doc.worker) {
    workerName = cleanOptionalString((doc.worker as { label?: unknown }).label);
  }
  if (!workerName && workerId) {
    workerName = cleanOptionalString(ctx.workerById?.get(workerId)?.label);
  }

  const start = typeof doc.start === "number" ? doc.start : 0;
  const end = typeof doc.end === "number" ? doc.end : 0;
  const source = doc.source === "client" || doc.source === "admin" ? doc.source : null;
  const rawTreatments = Array.isArray(doc.treatments)
    ? doc.treatments.filter((item): item is string => typeof item === "string")
    : [];
  const rawProcessId = typeof doc.processId === "number" ? doc.processId : undefined;
  const effectiveTreatmentIds =
    rawTreatments.length > 0
      ? rawTreatments
      : rawProcessId !== undefined
        ? [...(ctx.processTreatmentsById?.get(rawProcessId) ?? [])]
        : [];

  const resolvedTreatmentTitles = effectiveTreatmentIds
    .map((trId) => ctx.treatmentTitleById?.get(trId))
    .filter((title): title is string => Boolean(title));

  const rawSummary = typeof doc.summary === "string" ? doc.summary.trim() : "";
  const rawLabel = cleanOptionalString(doc.label);

  // For studio-created bookings (`source === "admin"`), `doc.summary` holds internal staff notes
  // and `doc.label` holds optional client notes; customers should see resolved treatment titles.
  let summary = rawSummary;
  if (resolvedTreatmentTitles.length > 0 && (source === "admin" || !rawSummary)) {
    summary = resolvedTreatmentTitles.join(", ");
  } else if (source === "admin" && !rawSummary && rawLabel) {
    summary = rawLabel;
  }

  let centerLabel: string | null = source === "admin" ? null : rawLabel;
  if (!centerLabel && start > 0 && workerId && ctx.calendars && ctx.centerLabelByIndex) {
    const workerIndex =
      (doc.worker &&
      typeof doc.worker === "object" &&
      typeof (doc.worker as { index?: unknown }).index === "number"
        ? (doc.worker as { index: number }).index
        : undefined) ?? ctx.workerById?.get(workerId)?.index;

    if (workerIndex !== undefined && workerIndex >= 0) {
      const dateStr = getMadridDateParts(start).dateStr;
      const slots = resolveDayCalendarSlots(ctx.calendars, dateStr);
      const slot = slots.find((s) => s.workerIndex === workerIndex);
      if (slot) {
        centerLabel = ctx.centerLabelByIndex.get(slot.centerIndex) ?? null;
      }
    }
  }

  return {
    id,
    summary,
    start,
    end,
    duration: resolveBookingDurationMinutes(doc),
    treatments: rawTreatments,
    workerName,
    centerLabel,
    source,
  };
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

function formatMadridDateStr(timestampMs: number): string | null {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return null;
  const parts = getMadridDateParts(timestampMs);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function mapOrderDoc(
  doc: Document,
  options: {
    orderReceiptTokens?: OrderReceiptTokenService;
    billTokens?: BillTokenService;
    clientId?: string | null;
    billDaysByDate?: Map<string, DesktopClientBillDay>;
  } = {},
): CustomerOrderSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  const rawGifts = Array.isArray(doc.gifts) ? doc.gifts : [];
  const gifts = rawGifts
    .map((gift, index) => {
      if (typeof gift !== "object" || gift === null) return null;
      const g = gift as { id?: unknown; name?: unknown; amount?: unknown };
      const giftId = typeof g.id === "string" && g.id ? g.id : `${id}-${index}`;
      return {
        id: giftId,
        index,
        name: typeof g.name === "string" ? g.name : "",
        amount: typeof g.amount === "number" ? g.amount : 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const payed = Boolean(doc.payed);
  const rawAmount = typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : 0;
  const amountEur = Math.round((rawAmount / 100) * 100) / 100;
  const timestamp = typeof doc.timestamp === "number" ? doc.timestamp : 0;
  const dateStr = payed ? formatMadridDateStr(timestamp) : null;
  const matchingBillDay = dateStr ? options.billDaysByDate?.get(dateStr) : undefined;
  const invoiceDownloadPath =
    matchingBillDay?.billNumber &&
    matchingBillDay.billInfo &&
    options.clientId &&
    options.billTokens &&
    dateStr
      ? buildSignedBillPdfPath(
          options.clientId,
          dateStr,
          options.billTokens.signToken(options.clientId, dateStr),
          true,
        )
      : null;

  return {
    id,
    amount: amountEur,
    created: typeof doc.created === "string" ? doc.created : "",
    timestamp,
    payed,
    itemsCount: Array.isArray(doc.cart) ? doc.cart.length : 0,
    gifts,
    ...(payed && options.orderReceiptTokens
      ? { receiptToken: options.orderReceiptTokens.signToken(id) }
      : {}),
    ...(matchingBillDay && dateStr
      ? {
          canRequestInvoice: true,
          invoiceDateStr: dateStr,
          invoiceNumber: matchingBillDay.billNumber,
          invoiceDownloadPath,
        }
      : {}),
  };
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
  const bookingFilter = buildBookingClientMatch(customer);
  const orderFilter = buildOrderClientMatch(customer);
  const legacyClientId = customer.emailVerified ? customer.legacyUserId : null;

  const [bookingDocs, bonusDocs, orderDocs, billDaysResult] = await Promise.all([
    bookingFilter
      ? db.collection("bookings").find(bookingFilter).sort({ start: -1 }).limit(20).toArray()
      : Promise.resolve([]),
    legacyClientId
      ? db
          .collection("bonus")
          .find({ clientId: legacyClientId })
          .sort({ created: -1 })
          .limit(20)
          .toArray()
      : Promise.resolve([]),
    orderFilter
      ? db.collection("orders").find(orderFilter).sort({ timestamp: -1 }).limit(20).toArray()
      : Promise.resolve([]),
    legacyClientId && options.billTokens
      ? fetchDesktopClientBillDays(db, legacyClientId, { billTokens: options.billTokens }).match(
          (res) => res,
          () => null,
        )
      : Promise.resolve(null),
  ]);

  const billDaysByDate = new Map<string, DesktopClientBillDay>();
  if (billDaysResult) {
    for (const day of billDaysResult.days) {
      billDaysByDate.set(day.dateStr, day);
    }
  }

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

/**
 * Generates (or updates) the official day invoice for an authenticated customer's paid order
 * and sends the signed PDF download link to the customer's email.
 */
export function requestCustomerOrderInvoice(
  db: Db,
  customer: AuthSessionUser,
  input: RequestCustomerOrderInvoiceInput,
  options: {
    billTokens: BillTokenService;
    mailer?: AuthMailer;
    apiOrigin?: string;
    webOrigin?: string;
  },
): ResultAsync<RequestCustomerOrderInvoiceResponse, ApiError> {
  if (!customer.emailVerified || !customer.legacyUserId) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Tu cuenta debe estar verificada y vinculada para solicitar una factura.",
        service: "customer-invoice",
      }),
    );
  }

  const clientId = customer.legacyUserId;
  const orderFilter = buildOrderClientMatch(customer);
  if (!orderFilter) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No se pudo verificar la titularidad del pedido.",
        service: "customer-invoice",
      }),
    );
  }

  return ResultAsync.fromPromise(
    db.collection("orders").findOne({
      $and: [buildMongoIdFilter(input.orderId), orderFilter],
    }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load order for invoice request",
        service: "customer-invoice",
        originalError: error,
      }),
  ).andThen((orderDoc) => {
    if (!orderDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado.",
          service: "customer-invoice",
        }),
      );
    }

    if (!orderDoc.payed) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Solo se puede emitir factura para pedidos pagados.",
          service: "customer-invoice",
        }),
      );
    }

    const timestamp = typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0;
    const dateStr = formatMadridDateStr(timestamp);
    if (!dateStr) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No se pudo determinar la fecha del pedido.",
          service: "customer-invoice",
        }),
      );
    }

    return saveDesktopClientBill(
      db,
      {
        clientId,
        dateStr,
        billInfo: input.billInfo,
      },
      { billTokens: options.billTokens },
    ).andThen((saved) =>
      sendDesktopClientBillEmail(
        db,
        { clientId, dateStr },
        {
          billTokens: options.billTokens,
          mailer: options.mailer,
          apiOrigin: options.apiOrigin,
          webOrigin: options.webOrigin,
        },
      ).map((sent) =>
        requestCustomerOrderInvoiceResponseSchema.parse({
          billNumber: sent.billNumber,
          dateStr,
          email: sent.email,
          pdfUrl: sent.pdfUrl,
          downloadPath: saved.downloadPath,
          sent: true,
        }),
      ),
    );
  });
}

export class AccountDeletionBlockedError extends Error {
  constructor(
    public readonly code: "CONFLICT" | "FORBIDDEN",
    public readonly reasonCode: "FUTURE_BOOKINGS_EXIST" | "STAFF_ACCOUNT_FORBIDDEN",
    message: string,
  ) {
    super(message);
    this.name = "AccountDeletionBlockedError";
  }
}

function buildCaseInsensitiveBookingClientMatch(customer: {
  email: string;
  emailVerified: boolean;
  legacyUserId: string | null;
}): Record<string, unknown> | null {
  if (!customer.emailVerified) return null;
  const normalized = normalizeEmail(customer.email);
  const clauses: Record<string, unknown>[] = [];
  if (normalized) {
    const caseInsensitive = new RegExp(`^${escapeRegex(normalized)}$`, "i");
    clauses.push({ email: normalized }, { email: caseInsensitive });
  }
  if (customer.legacyUserId) {
    clauses.push({ clientId: customer.legacyUserId });
  }
  if (clauses.length === 0) return null;
  return clauses.length === 1 ? clauses[0]! : { $or: clauses };
}

/** Ensures a customer can self-delete (customer role only, with zero upcoming bookings). */
export async function assertCustomerEligibleForDeletion(
  db: Db,
  customer: Pick<AuthSessionUser, "role" | "email" | "emailVerified" | "legacyUserId">,
  nowMs = Date.now(),
): Promise<void> {
  if (customer.role !== "customer") {
    throw new AccountDeletionBlockedError(
      "FORBIDDEN",
      "STAFF_ACCOUNT_FORBIDDEN",
      "Staff and admin accounts cannot be self-deleted",
    );
  }

  const bookingMatch = buildCaseInsensitiveBookingClientMatch(customer);
  if (!bookingMatch) return;

  const futureBookings = await db
    .collection("bookings")
    .find({
      ...bookingMatch,
      start: { $gt: nowMs },
    })
    .limit(1)
    .toArray();

  if (futureBookings.length > 0) {
    throw new AccountDeletionBlockedError(
      "CONFLICT",
      "FUTURE_BOOKINGS_EXIST",
      "Cannot delete account while future appointments exist",
    );
  }
}

/** Anonymizes legacy studio customer PII and removes newsletter subscriptions after Better Auth account deletion. */
export async function purgeCustomerDataAfterDeletion(
  db: Db,
  target: {
    id: string;
    email: string;
    legacyUserId: string | null;
    emailVerified: boolean;
    preferredLocale: "es" | "en" | null;
    name: string;
  },
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): Promise<void> {
  const nowMs = options.nowMs ?? Date.now();
  const normalizedEmail = normalizeEmail(target.email);

  if (target.emailVerified) {
    const legacyClauses: Record<string, unknown>[] = [];
    if (target.legacyUserId) {
      if (ObjectId.isValid(target.legacyUserId)) {
        legacyClauses.push(
          { _id: new ObjectId(target.legacyUserId) },
          { _id: target.legacyUserId as unknown as ObjectId },
        );
      } else {
        legacyClauses.push({ _id: target.legacyUserId as unknown as ObjectId });
      }
    }
    if (normalizedEmail) {
      const caseInsensitive = new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i");
      legacyClauses.push(
        { email: normalizedEmail },
        { email: caseInsensitive },
        { _email: normalizedEmail },
      );
    }

    if (legacyClauses.length > 0) {
      await db.collection("users").updateMany(
        {
          deleted: { $ne: true },
          $or: legacyClauses,
        },
        {
          $set: {
            deleted: true,
            deletedAt: nowMs,
            active: false,
            privacy: false,
            email: "",
            _email: "",
            name: "Cuenta eliminada",
            surname: "",
            tel: "",
            hash: "",
            activationCode: "",
            notes: "",
            ip: "",
            fb_id: "",
            fb_cardId: "",
            notifications: {
              bookReminder: "email",
              promotions: "none",
              news: "none",
            },
            lastActionOnline: nowMs,
          },
        },
      );
    }

    const pastBookingMatch = buildCaseInsensitiveBookingClientMatch(target);
    if (pastBookingMatch) {
      await db
        .collection("bookings")
        .updateMany(
          {
            ...pastBookingMatch,
            start: { $lte: nowMs },
          },
          { $set: { email: "" } },
        )
        .catch(() => {});
    }

    if (normalizedEmail) {
      await db
        .collection("newsletter_subscribers")
        .deleteMany({ email: normalizedEmail })
        .catch(() => {});
    }

    if (options.mailer && normalizedEmail) {
      await options.mailer
        .sendEmail(
          buildAccountDeletedEmailMessage({
            email: normalizedEmail,
            name: target.name,
            locale: target.preferredLocale === "en" ? "en" : "es",
          }),
        )
        .catch(() => {});
    }
  }
}

/** Deletes a customer's Better Auth credentials/sessions and GDPR-anonymizes linked legacy PII. */
export function deleteCustomerAccount(
  db: Db,
  customer: AuthSessionUser,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): ResultAsync<DeleteCustomerAccountResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();

  return ResultAsync.fromPromise(
    (async () => {
      await assertCustomerEligibleForDeletion(db, customer, nowMs);

      const userIdValues: Array<string | ObjectId> = ObjectId.isValid(customer.id)
        ? [customer.id, new ObjectId(customer.id)]
        : [customer.id];

      await db.collection("session").deleteMany({ userId: { $in: userIdValues } });
      await db.collection("account").deleteMany({ userId: { $in: userIdValues } });
      await db
        .collection("verification")
        .deleteMany({ value: { $in: userIdValues } })
        .catch(() => {});
      await db.collection("user").deleteMany(buildMongoIdFilter(customer.id));

      await purgeCustomerDataAfterDeletion(db, customer, { mailer: options.mailer, nowMs });

      return deleteCustomerAccountResponseSchema.parse({ deleted: true });
    })(),
    (error) => {
      if (error instanceof AccountDeletionBlockedError) {
        return apiError({
          code: error.code,
          message: error.message,
          service: "account",
          originalError: error,
        });
      }
      return apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete customer account",
        service: "account",
        originalError: error,
      });
    },
  );
}
