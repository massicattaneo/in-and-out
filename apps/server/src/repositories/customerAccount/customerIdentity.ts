import {
  legacyUserDocSchema,
  type AuthSessionUser,
  type LegacyUserDoc,
  type UpdateCustomerProfileInput,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { syncNewsletterSubscriberFromProfile } from "../newsletter.js";
import {
  buildLegacyUserIdFilter,
  buildMongoIdFilter,
  cleanOptionalString,
  escapeRegex,
  normalizeEmail,
  parseLocale,
  parseRole,
} from "./customerIdentifiers.js";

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

interface SessionProfileFields {
  legacyUserId: string | null;
  name: string;
  surname: string | null;
  phone: string | null;
  preferredLocale: "es" | "en" | null;
}

interface UpdatedProfileFields {
  nextName: string;
  nextSurname: string;
  nextPhone: string;
  nextLocale: "es" | "en";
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

  const doc = await db.collection("users").findOne(buildLegacyUserIdFilter(trimmed));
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

function pickSessionField(dbUser: Document | null, key: string, fallback: unknown): unknown {
  if (dbUser && dbUser[key] !== undefined && dbUser[key] !== null) {
    return dbUser[key];
  }
  return fallback;
}

function extractInitialSessionFields(
  sessionUser: RawSessionUser,
  dbUser: Document | null,
  email: string,
): SessionProfileFields {
  const fallbackName = email.split("@")[0] ?? "Cliente";
  const resolvedName = cleanOptionalString(pickSessionField(dbUser, "name", sessionUser.name));

  return {
    legacyUserId: cleanOptionalString(
      pickSessionField(dbUser, "legacyUserId", sessionUser.legacyUserId),
    ),
    surname: cleanOptionalString(pickSessionField(dbUser, "surname", sessionUser.surname)),
    phone: cleanOptionalString(pickSessionField(dbUser, "phone", sessionUser.phone)),
    preferredLocale: parseLocale(
      pickSessionField(dbUser, "preferredLocale", sessionUser.preferredLocale),
    ),
    name: resolvedName ?? fallbackName,
  };
}

function hasProfileEnrichmentChanged(
  current: SessionProfileFields,
  enriched: ReturnType<typeof buildLegacyEnrichment>,
): boolean {
  return (
    current.legacyUserId !== enriched.legacyUserId ||
    current.surname !== enriched.surname ||
    current.phone !== enriched.phone ||
    current.preferredLocale !== enriched.preferredLocale ||
    current.name !== enriched.name
  );
}

async function loadLinkedLegacyCustomer(
  db: Db,
  email: string,
  legacyUserId: string | null,
): Promise<LegacyUserDoc | null> {
  if (legacyUserId) {
    return findLegacyUserById(db, legacyUserId);
  }
  return findLegacyUserByEmail(db, email);
}

async function syncVerifiedLegacyEnrichment(
  db: Db,
  params: {
    sessionUserId: string;
    dbUser: Document | null;
    email: string;
    fields: SessionProfileFields;
  },
): Promise<{
  fields: SessionProfileFields;
  notifications: AuthSessionUser["notifications"];
}> {
  const legacyDoc = await loadLinkedLegacyCustomer(db, params.email, params.fields.legacyUserId);
  if (!legacyDoc) {
    return { fields: params.fields, notifications: null };
  }

  const enriched = buildLegacyEnrichment(legacyDoc, params.fields);
  const nextFields: SessionProfileFields = {
    legacyUserId: enriched.legacyUserId,
    surname: enriched.surname,
    phone: enriched.phone,
    preferredLocale: enriched.preferredLocale,
    name: enriched.name,
  };

  if (params.dbUser && hasProfileEnrichmentChanged(params.fields, enriched)) {
    await db.collection("user").updateOne(buildMongoIdFilter(params.sessionUserId), {
      $set: {
        legacyUserId: nextFields.legacyUserId,
        surname: nextFields.surname ?? "",
        phone: nextFields.phone ?? "",
        preferredLocale: nextFields.preferredLocale,
        name: nextFields.name,
      },
    });
  }

  return {
    fields: nextFields,
    notifications: legacyDoc.notifications ?? null,
  };
}

/**
 * Resolves the enriched customer session user, automatically linking a verified Better Auth user
 * to their matching legacy `users._id` record on first access.
 */
export async function resolveAuthenticatedCustomer(
  db: Db,
  sessionUser: RawSessionUser,
): Promise<AuthSessionUser> {
  const dbUser = await db.collection("user").findOne(buildMongoIdFilter(sessionUser.id));
  const email = normalizeEmail(sessionUser.email);
  const emailVerified = Boolean(
    pickSessionField(dbUser, "emailVerified", sessionUser.emailVerified),
  );
  const initialFields = extractInitialSessionFields(sessionUser, dbUser, email);

  const resolved = emailVerified
    ? await syncVerifiedLegacyEnrichment(db, {
        sessionUserId: sessionUser.id,
        dbUser,
        email,
        fields: initialFields,
      })
    : { fields: initialFields, notifications: null };

  return {
    id: sessionUser.id,
    email,
    name: resolved.fields.name,
    surname: resolved.fields.surname,
    phone: resolved.fields.phone,
    emailVerified,
    image: cleanOptionalString(pickSessionField(dbUser, "image", sessionUser.image)),
    role: parseRole(pickSessionField(dbUser, "role", sessionUser.role)),
    legacyUserId: emailVerified ? resolved.fields.legacyUserId : null,
    preferredLocale: resolved.fields.preferredLocale,
    notifications: resolved.notifications,
  };
}

function resolveUpdatedProfileFields(
  current: AuthSessionUser,
  input: UpdateCustomerProfileInput,
): UpdatedProfileFields {
  return {
    nextName: input.name.trim(),
    nextSurname: input.surname?.trim() ?? current.surname ?? "",
    nextPhone: input.phone?.trim() ?? current.phone ?? "",
    nextLocale: input.preferredLocale ?? current.preferredLocale ?? "es",
  };
}

async function updateLinkedLegacyProfile(
  db: Db,
  legacyUserId: string,
  fields: UpdatedProfileFields,
  notifications?: UpdateCustomerProfileInput["notifications"],
): Promise<void> {
  const legacySet: Record<string, unknown> = {
    name: fields.nextName,
    surname: fields.nextSurname,
    tel: fields.nextPhone,
    lang: fields.nextLocale,
  };
  if (notifications) {
    legacySet.notifications = notifications;
  }

  await db
    .collection("users")
    .updateOne(buildLegacyUserIdFilter(legacyUserId), { $set: legacySet });
}

/** Updates customer profile fields on both Better Auth `user` and linked legacy `users`. */
export async function updateCustomerProfile(
  db: Db,
  sessionUser: RawSessionUser,
  input: UpdateCustomerProfileInput,
): Promise<AuthSessionUser> {
  const current = await resolveAuthenticatedCustomer(db, sessionUser);
  const fields = resolveUpdatedProfileFields(current, input);

  await db.collection("user").updateOne(buildMongoIdFilter(sessionUser.id), {
    $set: {
      name: fields.nextName,
      surname: fields.nextSurname,
      phone: fields.nextPhone,
      preferredLocale: fields.nextLocale,
      updatedAt: new Date(),
    },
  });

  if (current.legacyUserId) {
    await updateLinkedLegacyProfile(db, current.legacyUserId, fields, input.notifications);
  }

  if (input.notifications && current.email) {
    await syncNewsletterSubscriberFromProfile(db, {
      email: current.email,
      promotionsPref: input.notifications.promotions,
      locale: fields.nextLocale,
      legacyUserId: current.legacyUserId ?? null,
    });
  }

  return {
    ...current,
    name: fields.nextName,
    surname: fields.nextSurname || null,
    phone: fields.nextPhone || null,
    preferredLocale: fields.nextLocale,
    notifications: input.notifications ?? current.notifications,
  };
}
