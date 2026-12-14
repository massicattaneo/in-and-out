import {
  apiError,
  BANK_DEPOSIT_DESCRIPTION,
  desktopCashCenterSummarySchema,
  desktopCashDayResponseSchema,
  desktopCashDeleteResponseSchema,
  desktopCashEntrySchema,
  legacyCenterIdSchema,
  MAX_DRAWER_CASH_EUR,
  type ApiError,
  type DesktopCashCenterSummary,
  type DesktopCashCreateInput,
  type DesktopCashDayResponse,
  type DesktopCashDeleteResponse,
  type DesktopCashDepositInput,
  type DesktopCashEntry,
  type DesktopCashUpdateInput,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";
import { fetchActivePhysicalCenters } from "./centers.js";
import { resolveDesktopAllowedCenters } from "./desktopAuth.js";
import { fromMongoPromise } from "../trpc/helpers.js";

const CASH_STARTING_DATE_MS = new Date("2021-10-12").getTime();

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

function buildMongoDocIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function normalizeCashType(value: unknown): DesktopCashEntry["type"] {
  if (value === "tarjeta" || value === "efectivo" || value === "stripe" || value === "sabadell") {
    return value;
  }
  return "efectivo";
}

function normalizeCashUser(value: unknown): LegacyCenterId {
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : "salitre";
}

function mapRawCashDoc(
  raw: Record<string, unknown>,
  clientNameById: ReadonlyMap<string, string>,
): DesktopCashEntry | null {
  const id = asIdString(raw._id);
  const date = typeof raw.date === "number" && Number.isFinite(raw.date) ? raw.date : Number.NaN;
  const amount = typeof raw.amount === "number" && Number.isFinite(raw.amount) ? raw.amount : 0;
  if (!id || !Number.isFinite(date)) return null;

  const clientId = asIdString(raw.clientId);
  const user = normalizeCashUser(raw.user);
  const billNumber = normalizeBillNumber(raw.billNumber);

  return desktopCashEntrySchema.parse({
    id,
    amount,
    clientId,
    clientName: clientId ? (clientNameById.get(clientId) ?? "") : "",
    date,
    timeLabel: getMadridDateParts(date).timeLabel,
    description: typeof raw.description === "string" ? raw.description : "",
    type: normalizeCashType(raw.type),
    user,
    billNumber,
    cart: Array.isArray(raw.cart)
      ? raw.cart.filter((item): item is string => typeof item === "string")
      : [],
    canModify: user !== "online" && !billNumber,
  });
}

async function resolveClientNamesByIds(
  db: Db,
  clientIds: readonly string[],
): Promise<Map<string, string>> {
  const cleanIds = Array.from(new Set(clientIds.map((id) => id.trim()).filter(Boolean)));
  const result = new Map<string, string>();
  if (cleanIds.length === 0) return result;

  const objectIds = cleanIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const orFilters: Array<Record<string, unknown>> = [{ _id: { $in: cleanIds } }];
  if (objectIds.length > 0) {
    orFilters.push({ _id: { $in: objectIds } });
  }

  const users = await db
    .collection("users")
    .find({ $or: orFilters }, { projection: { _id: 1, name: 1, surname: 1 } })
    .toArray();

  for (const user of users) {
    const row = user as Record<string, unknown>;
    const id = asIdString(row._id);
    if (!id) continue;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const surname = typeof row.surname === "string" ? row.surname.trim() : "";
    const fullName = [name, surname].filter(Boolean).join(" ");
    if (fullName) {
      result.set(id, fullName);
    }
  }
  return result;
}

async function resolveVisibleCashCenters(db: Db, desktopUser: DesktopUser) {
  const allPhysicalCenters = await fetchActivePhysicalCenters(db);
  const allowedCenters = resolveDesktopAllowedCenters(desktopUser);

  if (allowedCenters.length === 0) {
    return {
      physicalCenters: allPhysicalCenters,
      includeOnline: true,
    };
  }

  const allowedSet = new Set(allowedCenters);
  return {
    physicalCenters: allPhysicalCenters.filter((c) => allowedSet.has(c.id)),
    includeOnline: allowedSet.has("online"),
  };
}

async function fetchCumulativeCashUpTo(
  db: Db,
  centerId: string,
  tillMs: number,
  adjustment: number,
): Promise<number> {
  const rows = await db
    .collection("cash")
    .aggregate<{ total?: number }>([
      {
        $match: {
          type: "efectivo",
          user: centerId,
          date: { $gte: CASH_STARTING_DATE_MS, $lte: tillMs },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$amount" },
        },
      },
    ])
    .toArray();

  const total = typeof rows[0]?.total === "number" ? rows[0].total : 0;
  return Math.min(MAX_DRAWER_CASH_EUR, roundCurrency(total + adjustment));
}

/** Fetches day cash movements and per-center drawer summaries for `/caja`. */
export async function fetchDesktopCashDay(
  db: Db,
  desktopUser: DesktopUser,
  dateStr: string,
): Promise<DesktopCashDayResponse> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const { physicalCenters, includeOnline } = await resolveVisibleCashCenters(db, desktopUser);

  const visibleCenterIds: LegacyCenterId[] = [
    ...physicalCenters.map((c) => normalizeCashUser(c.id)),
    ...(includeOnline ? (["online"] as const) : []),
  ];

  const [rawCashRows, settingsDoc, actualCashTotals] = await Promise.all([
    visibleCenterIds.length > 0
      ? db
          .collection("cash")
          .find({
            user: { $in: visibleCenterIds },
            date: { $gte: dayStartMs, $lte: dayEndMs },
          })
          .sort({ date: -1 })
          .toArray()
      : Promise.resolve([]),
    db.collection("settings").findOne({}),
    Promise.all(
      physicalCenters.map(async (center) => {
        // Read settings after promise resolves below? We fetch settings outside or handle inside.
        return center.id;
      }),
    ),
  ]);

  const cashAdjustments =
    settingsDoc &&
    typeof settingsDoc === "object" &&
    settingsDoc.cashAdjustments !== null &&
    typeof settingsDoc.cashAdjustments === "object"
      ? (settingsDoc.cashAdjustments as Record<string, unknown>)
      : {};

  const cumulativeCashEntries = await Promise.all(
    actualCashTotals.map(async (centerId) => {
      const rawAdj = cashAdjustments[centerId];
      const adjustment = typeof rawAdj === "number" && Number.isFinite(rawAdj) ? rawAdj : 0;
      const total = await fetchCumulativeCashUpTo(db, centerId, dayEndMs, adjustment);
      return [centerId, total] as const;
    }),
  );
  const cumulativeByCenter = new Map<string, number>(cumulativeCashEntries);

  const clientIds = rawCashRows.map((row) => asIdString((row as Record<string, unknown>).clientId));
  const clientNameById = await resolveClientNamesByIds(db, clientIds);

  const entries: DesktopCashEntry[] = [];
  for (const raw of rawCashRows) {
    const mapped = mapRawCashDoc(raw as Record<string, unknown>, clientNameById);
    if (mapped) entries.push(mapped);
  }
  entries.sort((a, b) => b.date - a.date);

  const summaries: DesktopCashCenterSummary[] = [];
  for (const center of physicalCenters) {
    const centerEntries = entries.filter((entry) => entry.user === center.id);
    const cash = roundCurrency(
      centerEntries
        .filter((entry) => entry.amount > 0 && entry.type === "efectivo")
        .reduce((sum, entry) => sum + entry.amount, 0),
    );
    const card = roundCurrency(
      centerEntries
        .filter((entry) => entry.amount > 0 && entry.type === "tarjeta")
        .reduce((sum, entry) => sum + entry.amount, 0),
    );
    const debit = roundCurrency(
      centerEntries
        .filter((entry) => entry.amount < 0 && entry.description !== BANK_DEPOSIT_DESCRIPTION)
        .reduce((sum, entry) => sum - entry.amount, 0),
    );
    const deposit = roundCurrency(
      centerEntries
        .filter((entry) => entry.amount < 0 && entry.description === BANK_DEPOSIT_DESCRIPTION)
        .reduce((sum, entry) => sum - entry.amount, 0),
    );
    const cumulativeEndOfDay = cumulativeByCenter.get(center.id) ?? 0;
    const actualCashBeforeToday = roundCurrency(cumulativeEndOfDay - cash);
    const totalDrawerCash = roundCurrency(cash + actualCashBeforeToday);

    summaries.push(
      desktopCashCenterSummarySchema.parse({
        centerId: normalizeCashUser(center.id),
        label: center.label,
        color: center.color,
        isOnline: false,
        card,
        debit,
        deposit,
        cash,
        actualCashBeforeToday,
        totalDrawerCash,
        sabadell: 0,
      }),
    );
  }

  if (includeOnline) {
    const onlineEntries = entries.filter((entry) => entry.user === "online");
    const sabadell = roundCurrency(
      onlineEntries
        .filter((entry) => entry.amount > 0 && entry.type === "sabadell")
        .reduce((sum, entry) => sum + entry.amount, 0),
    );
    summaries.push(
      desktopCashCenterSummarySchema.parse({
        centerId: "online",
        label: "ONLINE",
        color: "#e7e5e4",
        isOnline: true,
        card: 0,
        debit: 0,
        deposit: 0,
        cash: 0,
        actualCashBeforeToday: 0,
        totalDrawerCash: 0,
        sabadell,
      }),
    );
  }

  const totalEntradas = roundCurrency(
    summaries.reduce((sum, item) => sum + item.card + item.cash + item.sabadell, 0),
  );

  return desktopCashDayResponseSchema.parse({
    date: dateStr,
    entries,
    summaries,
    totalEntradas,
    editableCenters: physicalCenters.map((c) => ({
      id: normalizeCashUser(c.id),
      label: c.label,
      color: c.color,
    })),
    isMultipleCenter: visibleCenterIds.length > 1,
  });
}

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
      const rawClientId = input.clientId.trim();
      const cleanClientId = rawClientId.toLowerCase() === "unknown" ? "" : rawClientId;
      const storedClientId = cleanClientId
        ? ObjectId.isValid(cleanClientId)
          ? new ObjectId(cleanClientId)
          : cleanClientId
        : "";
      const cleanCart = (input.cart ?? []).map((item) => item.trim()).filter(Boolean);

      const newDoc: Record<string, unknown> = {
        _id: new ObjectId(),
        amount: roundCurrency(input.amount),
        clientId: storedClientId,
        date: input.date,
        description: input.description.trim(),
        type: input.type,
        user: input.user,
        cart: cleanCart,
      };

      return fromMongoPromise(
        (async () => {
          await db.collection("cash").insertOne(newDoc);
          const clientNames = cleanClientId
            ? await resolveClientNamesByIds(db, [cleanClientId])
            : new Map<string, string>();
          const mapped = mapRawCashDoc(newDoc, clientNames);
          if (!mapped) throw new Error("Failed to normalize created cash entry");
          return mapped;
        })(),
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
  return fromMongoPromise(
    Promise.all([
      resolveVisibleCashCenters(db, desktopUser),
      db.collection("cash").findOne(buildMongoDocIdFilter(input.id)),
    ]),
    "Failed to load cash entry",
  ).andThen(([{ physicalCenters }, existing]) => {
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
    const editableIds = new Set(physicalCenters.map((c) => c.id));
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

    if (!editableIds.has(currentUser) || !editableIds.has(input.user)) {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "No tienes permisos para modificar este movimiento de caja",
          service: "desktop-cash",
        }),
      );
    }

    const updates = {
      amount: roundCurrency(input.amount),
      date: input.date,
      description: input.description.trim(),
      type: input.type,
      user: input.user,
    };

    return fromMongoPromise(
      (async () => {
        await db.collection("cash").updateOne(buildMongoDocIdFilter(input.id), {
          $set: updates,
        });
        const merged: Record<string, unknown> = { ...row, ...updates };
        const clientId = asIdString(merged.clientId);
        const clientNames = clientId
          ? await resolveClientNamesByIds(db, [clientId])
          : new Map<string, string>();
        const mapped = mapRawCashDoc(merged, clientNames);
        if (!mapped) throw new Error("Failed to normalize updated cash entry");
        return mapped;
      })(),
      "Failed to update cash entry",
    );
  });
}

/** Deletes an existing non-billed, non-online cash entry. */
export function deleteDesktopCashEntry(
  db: Db,
  desktopUser: DesktopUser,
  id: string,
): ResultAsync<DesktopCashDeleteResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      resolveVisibleCashCenters(db, desktopUser),
      db.collection("cash").findOne(buildMongoDocIdFilter(id)),
    ]),
    "Failed to load cash entry",
  ).andThen(([{ physicalCenters }, existing]) => {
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
    const editableIds = new Set(physicalCenters.map((c) => c.id));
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

    return fromMongoPromise(
      db
        .collection("cash")
        .deleteOne(buildMongoDocIdFilter(id))
        .then(() =>
          desktopCashDeleteResponseSchema.parse({
            deleted: true,
            id: asIdString(row._id) || id.trim(),
          }),
        ),
      "Failed to delete cash entry",
    );
  });
}
