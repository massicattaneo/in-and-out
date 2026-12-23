import {
  apiError,
  deleteCustomerAccountResponseSchema,
  type ApiError,
  type AuthSessionUser,
  type DeleteCustomerAccountResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { buildAccountDeletedEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import {
  buildCaseInsensitiveBookingClientMatch,
  buildLegacyUserIdClauses,
  buildMongoIdFilter,
  escapeRegex,
  normalizeEmail,
} from "./customerIdentifiers.js";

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

interface DeletionPurgeTarget {
  id: string;
  email: string;
  legacyUserId: string | null;
  emailVerified: boolean;
  preferredLocale: "es" | "en" | null;
  name: string;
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

function buildLegacyDeletionClauses(
  legacyUserId: string | null,
  normalizedEmail: string,
): Record<string, unknown>[] {
  const clauses: Record<string, unknown>[] = [];
  if (legacyUserId) {
    clauses.push(...buildLegacyUserIdClauses(legacyUserId));
  }
  if (normalizedEmail) {
    const caseInsensitive = new RegExp(`^${escapeRegex(normalizedEmail)}$`, "i");
    clauses.push(
      { email: normalizedEmail },
      { email: caseInsensitive },
      { _email: normalizedEmail },
    );
  }
  return clauses;
}

async function anonymizeLegacyCustomerRecords(
  db: Db,
  clauses: readonly Record<string, unknown>[],
  nowMs: number,
): Promise<void> {
  if (clauses.length === 0) return;
  await db.collection("users").updateMany(
    {
      deleted: { $ne: true },
      $or: [...clauses],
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

async function scrubPastBookingEmails(
  db: Db,
  target: DeletionPurgeTarget,
  nowMs: number,
): Promise<void> {
  const pastBookingMatch = buildCaseInsensitiveBookingClientMatch(target);
  if (!pastBookingMatch) return;
  await db.collection("bookings").updateMany(
    {
      ...pastBookingMatch,
      start: { $lte: nowMs },
    },
    { $set: { email: "" } },
  );
}

async function sendAccountDeletionConfirmation(
  mailer: AuthMailer,
  params: { email: string; name: string; preferredLocale: "es" | "en" | null },
): Promise<void> {
  await mailer
    .sendEmail(
      buildAccountDeletedEmailMessage({
        email: params.email,
        name: params.name,
        locale: params.preferredLocale === "en" ? "en" : "es",
      }),
    )
    .catch((err: unknown) => {
      console.warn("[gdpr-delete] Failed to send account deletion confirmation email", err);
    });
}

/** Anonymizes legacy studio customer PII and removes newsletter subscriptions after Better Auth account deletion. */
export async function purgeCustomerDataAfterDeletion(
  db: Db,
  target: DeletionPurgeTarget,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): Promise<void> {
  if (!target.emailVerified) return;

  const nowMs = options.nowMs ?? Date.now();
  const normalizedEmail = normalizeEmail(target.email);
  const legacyClauses = buildLegacyDeletionClauses(target.legacyUserId, normalizedEmail);

  await anonymizeLegacyCustomerRecords(db, legacyClauses, nowMs);
  await scrubPastBookingEmails(db, target, nowMs);

  if (normalizedEmail) {
    await db.collection("newsletter_subscribers").deleteMany({ email: normalizedEmail });
  }

  if (options.mailer && normalizedEmail) {
    await sendAccountDeletionConfirmation(options.mailer, {
      email: normalizedEmail,
      name: target.name,
      preferredLocale: target.preferredLocale,
    });
  }
}

async function eraseBetterAuthCredentials(db: Db, customerId: string): Promise<void> {
  const userIdValues: Array<string | ObjectId> = ObjectId.isValid(customerId)
    ? [customerId, new ObjectId(customerId)]
    : [customerId];

  await db.collection("session").deleteMany({ userId: { $in: userIdValues } });
  await db.collection("account").deleteMany({ userId: { $in: userIdValues } });
  await db.collection("verification").deleteMany({ value: { $in: userIdValues } });
  await db.collection("user").deleteMany(buildMongoIdFilter(customerId));
}

function mapAccountDeletionError(error: unknown): ApiError {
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
      await eraseBetterAuthCredentials(db, customer.id);
      await purgeCustomerDataAfterDeletion(db, customer, { mailer: options.mailer, nowMs });

      return deleteCustomerAccountResponseSchema.parse({ deleted: true });
    })(),
    mapAccountDeletionError,
  );
}
