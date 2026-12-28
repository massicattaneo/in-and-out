import {
  apiError,
  type ApiError,
  type DesktopClientCreateInput,
  type DesktopClientDetail,
  type DesktopClientUpdateInput,
  type DesktopUser,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { fetchDesktopClientById } from "./clientDetailQuery.js";
import { buildDesktopClientIdFilter, isObjectRecord } from "./clientRecordParsing.js";

function buildUpdatedNotifications(
  existingDoc: Record<string, unknown>,
  wantsNewsletter: boolean,
  restoreBookReminder: boolean,
): Record<string, unknown> {
  const existingNotifications = isObjectRecord(existingDoc.notifications)
    ? existingDoc.notifications
    : {};
  const nextPromotions = wantsNewsletter
    ? existingNotifications.promotions === "push"
      ? "push"
      : "email"
    : "none";
  const currentBookReminder =
    typeof existingNotifications.bookReminder === "string"
      ? existingNotifications.bookReminder
      : "email";
  const nextBookReminder =
    restoreBookReminder && currentBookReminder === "none" ? "email" : currentBookReminder;

  return {
    ...existingNotifications,
    bookReminder: nextBookReminder,
    promotions: nextPromotions,
  };
}

/** Updates a single client's basic profile details from `/clientes/:id` and returns the updated record. */
export async function updateDesktopClient(
  db: Db,
  input: DesktopClientUpdateInput,
): Promise<DesktopClientDetail | null> {
  const trimmed = input.id.trim();
  if (!trimmed) return null;

  const filter = buildDesktopClientIdFilter(trimmed);
  const existing = await db.collection("users").findOne(filter);
  if (!existing) return null;

  const doc = existing as Record<string, unknown>;
  const existingEmail = typeof doc.email === "string" ? doc.email.trim().toLowerCase() : "";
  const nextEmail = input.email.trim().toLowerCase();
  const emailChanged = nextEmail !== existingEmail;
  const restoreBookReminder = emailChanged && doc.emailBounced === true && Boolean(nextEmail);
  const nextNotifications = buildUpdatedNotifications(
    doc,
    input.wantsNewsletter,
    restoreBookReminder,
  );

  const updateOp: Record<string, unknown> = {
    $set: {
      name: input.name.trim(),
      surname: input.surname.trim(),
      tel: input.tel.trim(),
      email: nextEmail,
      notes: input.notes.trim(),
      notifications: nextNotifications,
    },
  };
  if (emailChanged) {
    updateOp.$unset = { emailBounced: "", emailBouncedAt: "", emailBounceReason: "" };
  }

  await db.collection("users").updateOne(filter, updateOp);

  return fetchDesktopClientById(db, trimmed);
}

/**
 * Soft-deletes a client from `users`, preserving historical records (`cash`, `bookings`, `orders`, `bonus`)
 * while marking the client inactive/deleted and freeing their email address (backed up into `_email`).
 */
export async function deleteDesktopClient(
  db: Db,
  clientId: string,
): Promise<DesktopClientDetail | null> {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const filter = buildDesktopClientIdFilter(trimmed);
  const existing = await db.collection("users").findOne(filter);
  if (!existing) return null;

  const doc = existing as Record<string, unknown>;
  const existingEmail = typeof doc.email === "string" ? doc.email.trim() : "";

  const updateFields: Record<string, unknown> = {
    active: false,
    privacy: false,
    deleted: true,
    email: "",
  };
  if (existingEmail) {
    updateFields._email = existingEmail;
  }

  await db.collection("users").updateOne(filter, {
    $set: updateFields,
  });

  return fetchDesktopClientById(db, trimmed);
}

function escapeEmailRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function insertDesktopClientRecord(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientCreateInput,
  cleanEmail: string,
): Promise<DesktopClientDetail> {
  const physicalCenters = desktopUser.kind === "center" ? [] : await fetchActivePhysicalCenters(db);
  const originUser =
    desktopUser.kind === "center" ? desktopUser.id : (physicalCenters[0]?.id ?? "salitre");

  const newId = new ObjectId();
  await db.collection("users").insertOne({
    _id: newId,
    created: Date.now(),
    email: cleanEmail,
    name: input.name.trim(),
    surname: input.surname.trim(),
    tel: input.tel.trim(),
    notes: input.notes.trim(),
    lang: "es",
    privacy: false,
    user: originUser,
    notifications: {
      bookReminder: "email",
      promotions: input.wantsNewsletter ? "email" : "none",
    },
  });

  const created = await fetchDesktopClientById(db, newId.toHexString());
  if (!created) throw new Error("Failed to load created client");
  return created;
}

/** Creates a new client in `users` from the desktop `+` button and returns its detail DTO. */
export function createDesktopClient(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientCreateInput,
): ResultAsync<DesktopClientDetail, ApiError> {
  const cleanEmail = input.email.trim().toLowerCase();

  const duplicateCheck = cleanEmail
    ? fromMongoPromise(
        db.collection("users").findOne({
          deleted: { $ne: true },
          isSmartInactive: { $ne: true },
          $or: [
            { email: cleanEmail },
            { email: new RegExp(`^${escapeEmailRegex(cleanEmail)}$`, "i") },
          ],
        }),
        "Failed to verify duplicate email",
      )
    : okAsync(null);

  return duplicateCheck.andThen((existing) => {
    if (existing) {
      return errAsync(
        apiError({
          code: "CONFLICT",
          message: "Ya existe un cliente con este email",
          service: "desktop-clients",
        }),
      );
    }

    return fromMongoPromise(
      insertDesktopClientRecord(db, desktopUser, input, cleanEmail),
      "Failed to create client",
    );
  });
}
