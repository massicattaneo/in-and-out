import {
  apiError,
  BANK_DEPOSIT_DESCRIPTION,
  desktopCashDeleteResponseSchema,
  roundCurrency,
  type ApiError,
  type DesktopCashCreateInput,
  type DesktopCashDeleteResponse,
  type DesktopCashDepositInput,
  type DesktopCashEntry,
  type DesktopCashUpdateInput,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asIdString,
  buildMongoDocIdFilter,
  mapRawCashDoc,
  normalizeBillNumber,
  normalizeCashUser,
  resolveClientNamesByIds,
  resolveVisibleCashCenters,
} from "./cashNormalization.js";

function assertEditableCenter(
  physicalCenterIds: ReadonlySet<string>,
  centerId: string,
): ResultAsync<void, ApiError> {
  if (!physicalCenterIds.has(centerId)) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No tienes permisos para registrar caja en este centro",
        service: "desktop-cash",
      }),
    );
  }
  return okAsync(undefined);
}

function buildStoredClientId(rawClientId: string): {
  cleanClientId: string;
  storedClientId: ObjectId | string;
} {
  const trimmed = rawClientId.trim();
  const cleanClientId = trimmed.toLowerCase() === "unknown" ? "" : trimmed;
  if (!cleanClientId) {
    return { cleanClientId: "", storedClientId: "" };
  }
  return {
    cleanClientId,
    storedClientId: ObjectId.isValid(cleanClientId) ? new ObjectId(cleanClientId) : cleanClientId,
  };
}

async function insertAndNormalizeCashEntry(
  db: Db,
  newDoc: Record<string, unknown>,
  cleanClientId: string,
): Promise<DesktopCashEntry> {
  await db.collection("cash").insertOne(newDoc);
  const clientNames = cleanClientId
    ? await resolveClientNamesByIds(db, [cleanClientId])
    : new Map<string, string>();
  const mapped = mapRawCashDoc(newDoc, clientNames);
  if (!mapped) throw new Error("Failed to normalize created cash entry");
  return mapped;
}

function loadEditableCashTarget(db: Db, desktopUser: DesktopUser, entryId: string) {
  return fromMongoPromise(
    Promise.all([
      resolveVisibleCashCenters(db, desktopUser),
      db.collection("cash").findOne(buildMongoDocIdFilter(entryId)),
    ]),
    "Failed to load cash entry",
  );
}

function validateCashEntryForUpdate(
  existing: unknown,
  editableIds: ReadonlySet<string>,
  targetUser: LegacyCenterId,
): ResultAsync<Record<string, unknown>, ApiError> {
  if (!existing) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Movimiento de caja no encontrado",
        service: "desktop-cash",
      }),
    );
  }

  const row = existing as Record<string, unknown>;
  const currentUser = normalizeCashUser(row.user);
  const billNumber = normalizeBillNumber(row.billNumber);

  if (currentUser === "online" || billNumber) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No se puede modificar un movimiento facturado u online",
        service: "desktop-cash",
      }),
    );
  }

  if (!editableIds.has(currentUser) || !editableIds.has(targetUser)) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No tienes permisos para modificar este movimiento de caja",
        service: "desktop-cash",
      }),
    );
  }

  return okAsync(row);
}

async function persistCashEntryUpdate(
  db: Db,
  row: Record<string, unknown>,
  input: DesktopCashUpdateInput,
): Promise<DesktopCashEntry> {
  const updates = {
    amount: roundCurrency(input.amount),
    date: input.date,
    description: input.description.trim(),
    type: input.type,
    user: input.user,
  };

  // Atomic guard: `{ billNumber: { $in: [null, ""] } }` matches missing/null/empty without clobbering `$or` in ID filter.
  const updateRes = await db.collection("cash").updateOne(
    {
      ...buildMongoDocIdFilter(input.id),
      user: { $ne: "online" },
      billNumber: { $in: [null, ""] },
    },
    { $set: updates },
  );
  if (updateRes.matchedCount === 0) {
    throw new Error("El movimiento ya fue facturado o modificado concurrentemente");
  }

  const merged: Record<string, unknown> = { ...row, ...updates };
  const clientId = asIdString(merged.clientId);
  const clientNames = clientId
    ? await resolveClientNamesByIds(db, [clientId])
    : new Map<string, string>();
  const mapped = mapRawCashDoc(merged, clientNames);
  if (!mapped) throw new Error("Failed to normalize updated cash entry");
  return mapped;
}

function validateCashEntryForDelete(
  existing: unknown,
  editableIds: ReadonlySet<string>,
): ResultAsync<Record<string, unknown>, ApiError> {
  if (!existing) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Movimiento de caja no encontrado",
        service: "desktop-cash",
      }),
    );
  }

  const row = existing as Record<string, unknown>;
  const currentUser = normalizeCashUser(row.user);
  const billNumber = normalizeBillNumber(row.billNumber);

  if (currentUser === "online" || billNumber) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No se puede eliminar un movimiento facturado u online",
        service: "desktop-cash",
      }),
    );
  }

  if (!editableIds.has(currentUser)) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "No tienes permisos para eliminar este movimiento de caja",
        service: "desktop-cash",
      }),
    );
  }

  return okAsync(row);
}

async function persistCashEntryDelete(
  db: Db,
  row: Record<string, unknown>,
  entryId: string,
): Promise<DesktopCashDeleteResponse> {
  const res = await db.collection("cash").deleteOne({
    ...buildMongoDocIdFilter(entryId),
    user: { $ne: "online" },
    billNumber: { $in: [null, ""] },
  });
  if (res.deletedCount === 0) {
    throw new Error("El movimiento ya fue facturado o eliminado concurrentemente");
  }
  return desktopCashDeleteResponseSchema.parse({
    deleted: true,
    id: asIdString(row._id) || entryId.trim(),
  });
}

/** Creates a manual cash or card entry (`+ CAJA` or click on client). */
export function createDesktopCashEntry(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopCashCreateInput,
): ResultAsync<DesktopCashEntry, ApiError> {
  return fromMongoPromise(
    resolveVisibleCashCenters(db, desktopUser),
    "Failed to resolve editable centers",
  ).andThen(({ physicalCenters }) => {
    const editableIds = new Set(physicalCenters.map((c) => c.id));
    return assertEditableCenter(editableIds, input.user).andThen(() => {
      const { cleanClientId, storedClientId } = buildStoredClientId(input.clientId);
      const cleanCart = (input.cart ?? []).map((item) => item.trim()).filter(Boolean);
      const cleanBookingId = input.bookingId?.trim() ?? "";
      const newDoc: Record<string, unknown> = {
        _id: new ObjectId(),
        amount: roundCurrency(input.amount),
        clientId: storedClientId,
        date: input.date,
        description: input.description.trim(),
        type: input.type,
        user: input.user,
        cart: cleanCart,
        ...(cleanBookingId ? { bookingId: cleanBookingId } : {}),
      };
      return fromMongoPromise(
        insertAndNormalizeCashEntry(db, newDoc, cleanClientId),
        "Failed to create cash entry",
      );
    });
  });
}

/** Creates a bank deposit entry (`+ DEPOSITO`). */
export function createDesktopCashDeposit(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopCashDepositInput,
): ResultAsync<DesktopCashEntry, ApiError> {
  return createDesktopCashEntry(db, desktopUser, {
    amount: -Math.abs(roundCurrency(input.amount)),
    clientId: "",
    date: input.date,
    description: BANK_DEPOSIT_DESCRIPTION,
    type: "efectivo",
    user: input.user,
  });
}

/** Updates an existing non-billed, non-online cash entry (`MODIFICA CAJA`). */
export function updateDesktopCashEntry(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopCashUpdateInput,
): ResultAsync<DesktopCashEntry, ApiError> {
  return loadEditableCashTarget(db, desktopUser, input.id).andThen(
    ([{ physicalCenters }, existing]) => {
      const editableIds = new Set(physicalCenters.map((c) => c.id));
      return validateCashEntryForUpdate(existing, editableIds, input.user).andThen((row) =>
        fromMongoPromise(persistCashEntryUpdate(db, row, input), "Failed to update cash entry"),
      );
    },
  );
}

/** Deletes an existing non-billed, non-online cash entry. */
export function deleteDesktopCashEntry(
  db: Db,
  desktopUser: DesktopUser,
  id: string,
): ResultAsync<DesktopCashDeleteResponse, ApiError> {
  return loadEditableCashTarget(db, desktopUser, id).andThen(([{ physicalCenters }, existing]) => {
    const editableIds = new Set(physicalCenters.map((c) => c.id));
    return validateCashEntryForDelete(existing, editableIds).andThen((row) =>
      fromMongoPromise(persistCashEntryDelete(db, row, id), "Failed to delete cash entry"),
    );
  });
}
