import {
  legacyUserDocSchema,
  type AuthSessionUser,
  type CustomerAccountOverview,
  type CustomerBonusSummary,
  type CustomerBookingSummary,
  type CustomerOrderSummary,
  type LegacyUserDoc,
  type UpdateCustomerProfileInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document } from "mongodb";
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

export function mapBookingDoc(doc: Document): CustomerBookingSummary | null {
  const id = doc._id ? String(doc._id) : "";
  if (!id) return null;

  let workerName: string | null = null;
  if (doc.worker && typeof doc.worker === "object" && "label" in doc.worker) {
    workerName = cleanOptionalString((doc.worker as { label?: unknown }).label);
  }

  const start = typeof doc.start === "number" ? doc.start : 0;
  const end = typeof doc.end === "number" ? doc.end : 0;

  return {
    id,
    summary: typeof doc.summary === "string" ? doc.summary : "",
    start,
    end,
    duration: resolveBookingDurationMinutes(doc),
    treatments: Array.isArray(doc.treatments)
      ? doc.treatments.filter((item): item is string => typeof item === "string")
      : [],
    workerName,
    centerLabel: cleanOptionalString(doc.label),
    source: doc.source === "client" || doc.source === "admin" ? doc.source : null,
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

function mapOrderDoc(doc: Document): CustomerOrderSummary | null {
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

  return {
    id,
    amount: typeof doc.amount === "number" ? doc.amount : 0,
    created: typeof doc.created === "string" ? doc.created : "",
    timestamp: typeof doc.timestamp === "number" ? doc.timestamp : 0,
    payed: Boolean(doc.payed),
    itemsCount: Array.isArray(doc.cart) ? doc.cart.length : 0,
    gifts,
  };
}

/** Fetches the authenticated customer's bookings, active/past bonus packs, and orders. */
export async function fetchCustomerAccountOverview(
  db: Db,
  customer: AuthSessionUser,
): Promise<CustomerAccountOverview> {
  const bookingFilter = buildBookingClientMatch(customer);
  const orderFilter = buildOrderClientMatch(customer);

  const [bookingDocs, bonusDocs, orderDocs] = await Promise.all([
    bookingFilter
      ? db.collection("bookings").find(bookingFilter).sort({ start: -1 }).limit(20).toArray()
      : Promise.resolve([]),
    customer.emailVerified && customer.legacyUserId
      ? db
          .collection("bonus")
          .find({ clientId: customer.legacyUserId })
          .sort({ created: -1 })
          .limit(20)
          .toArray()
      : Promise.resolve([]),
    orderFilter
      ? db.collection("orders").find(orderFilter).sort({ timestamp: -1 }).limit(20).toArray()
      : Promise.resolve([]),
  ]);

  return {
    bookings: bookingDocs
      .map(mapBookingDoc)
      .filter((item): item is CustomerBookingSummary => item !== null),
    bonuses: bonusDocs
      .map(mapBonusDoc)
      .filter((item): item is CustomerBonusSummary => item !== null),
    orders: orderDocs
      .map(mapOrderDoc)
      .filter((item): item is CustomerOrderSummary => item !== null),
  };
}
