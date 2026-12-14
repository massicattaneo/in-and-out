import {
  apiError,
  desktopBillInfoSchema,
  desktopClientBillDaySchema,
  desktopClientBillDaysResponseSchema,
  desktopSaveClientBillResponseSchema,
  desktopSendClientBillEmailResponseSchema,
  legacyCenterIdSchema,
  stripTrailingSlashes,
  type ApiError,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientBillDaysResponse,
  type DesktopSaveClientBillInput,
  type DesktopSaveClientBillResponse,
  type DesktopSendClientBillEmailInput,
  type DesktopSendClientBillEmailResponse,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { buildDayBillEmailMessage, type AuthMailer } from "../auth/mailer.js";
import type { BillTokenService } from "../pdf/billToken.js";
import type { BillPdfLineItem } from "../pdf/createBillPdf.js";
import { fromMongoPromise } from "../trpc/helpers.js";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";

const DEFAULT_BILL_REF = "14";
const MIN_BILL_COUNTER_WIDTH = 6;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

function buildMongoIdFilter(id: string): Record<string, unknown> {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function buildClientIdMatch(clientId: string): Record<string, unknown> {
  const trimmed = clientId.trim();
  if (ObjectId.isValid(trimmed)) {
    return { $or: [{ clientId: trimmed }, { clientId: new ObjectId(trimmed) }] };
  }
  return { clientId: trimmed };
}

function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function normalizeCenterId(value: unknown): LegacyCenterId {
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : "salitre";
}

function normalizeBillInfo(raw: unknown): DesktopBillInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  const nif = typeof obj.nif === "string" ? obj.nif.trim() : "";
  const address = typeof obj.address === "string" ? obj.address.trim() : "";
  const city = typeof obj.city === "string" ? obj.city.trim() : "";
  const cap = typeof obj.cap === "string" ? obj.cap.trim() : "";
  if (!name && !nif && !address && !city && !cap) return null;
  return desktopBillInfoSchema.parse({ name, nif, address, city, cap });
}

function isBillInfoComplete(info: DesktopBillInfo | null): info is DesktopBillInfo {
  return Boolean(info && info.name && info.nif && info.address && info.city && info.cap);
}

export function buildSignedBillPdfPath(
  clientId: string,
  dateStr: string,
  token: string,
  download = false,
): string {
  const params = new URLSearchParams({ token });
  if (download) params.set("download", "1");
  return `/api/pdf/bill/${encodeURIComponent(clientId)}/${encodeURIComponent(dateStr)}?${params.toString()}`;
}

export interface RawCashRowForGrouping {
  date: number;
  amount: number;
  description?: string;
  user?: unknown;
  billNumber?: unknown;
  billInfo?: unknown;
  isDeposit?: unknown;
}

/**
 * Pure helper that groups raw `cash` rows by `Europe/Madrid` calendar day (`YYYY-MM-DD`),
 * sorted newest first.
 */
export function groupClientCashRowsByDay(
  clientId: string,
  rows: readonly RawCashRowForGrouping[],
  billTokens?: BillTokenService,
): { days: DesktopClientBillDay[]; lastBillInfo: DesktopBillInfo | null } {
  const grouped = new Map<
    string,
    {
      dateStr: string;
      timestampMs: number;
      totalAmountEur: number;
      billNumber: string | null;
      billInfo: DesktopBillInfo | null;
      entriesCount: number;
      centerId: LegacyCenterId;
    }
  >();

  for (const row of rows) {
    if (row.isDeposit === true) continue;
    if (typeof row.date !== "number" || !Number.isFinite(row.date)) continue;
    const amount = typeof row.amount === "number" && Number.isFinite(row.amount) ? row.amount : 0;

    const { dateStr } = getMadridDateParts(row.date);
    const billNumber = normalizeBillNumber(row.billNumber);
    const billInfo = normalizeBillInfo(row.billInfo);
    const centerId = normalizeCenterId(row.user);

    const existing = grouped.get(dateStr);
    if (!existing) {
      grouped.set(dateStr, {
        dateStr,
        timestampMs: row.date,
        totalAmountEur: roundCurrency(amount),
        billNumber,
        billInfo,
        entriesCount: 1,
        centerId,
      });
    } else {
      existing.timestampMs = Math.min(existing.timestampMs, row.date);
      existing.totalAmountEur = roundCurrency(existing.totalAmountEur + amount);
      existing.entriesCount += 1;
      if (!existing.billNumber && billNumber) {
        existing.billNumber = billNumber;
      }
      if (!existing.billInfo && billInfo) {
        existing.billInfo = billInfo;
      }
    }
  }

  const sorted = Array.from(grouped.values()).sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  let lastBillInfo: DesktopBillInfo | null = null;

  const days = sorted.map((group) => {
    if (!lastBillInfo && group.billInfo) {
      lastBillInfo = group.billInfo;
    }

    const previewPath =
      group.billNumber && isBillInfoComplete(group.billInfo) && billTokens
        ? buildSignedBillPdfPath(
            clientId,
            group.dateStr,
            billTokens.signToken(clientId, group.dateStr),
            false,
          )
        : null;

    return desktopClientBillDaySchema.parse({
      ...group,
      previewPath,
    });
  });

  return { days, lastBillInfo };
}

/**
 * Pure helper that computes the next sequential bill number for a center `billRef`
 * given all existing bill numbers from `cash` and `orders`.
 */
export function computeNextSequentialBillNumber(
  billRef: string,
  existingBillNumbers: readonly string[],
): string {
  const cleanRef = billRef.trim() || DEFAULT_BILL_REF;
  const rx = new RegExp(`^${escapeRegex(cleanRef)}(\\d+)$`);

  let maxCounter = 0;
  let observedWidth = MIN_BILL_COUNTER_WIDTH;

  for (const raw of existingBillNumbers) {
    const trimmed = raw.trim();
    const match = rx.exec(trimmed);
    if (!match?.[1]) continue;
    const suffix = match[1];
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxCounter) {
      maxCounter = parsed;
    }
    if (suffix.length > observedWidth) {
      observedWidth = suffix.length;
    }
  }

  const nextCounter = maxCounter + 1;
  return `${cleanRef}${String(nextCounter).padStart(observedWidth, "0")}`;
}

/** Resolves the center's `billRef` and computes the next sequential `billNumber` across `cash` and `orders`. */
export async function generateNextBillNumberForCenter(
  db: Db,
  centerId: LegacyCenterId,
): Promise<string> {
  const centerDoc = await db
    .collection("centers")
    .findOne({ id: centerId }, { projection: { billRef: 1 } });

  const billRef =
    typeof centerDoc?.billRef === "string" && centerDoc.billRef.trim()
      ? centerDoc.billRef.trim()
      : DEFAULT_BILL_REF;

  const prefixRegex = new RegExp(`^${escapeRegex(billRef)}\\d+$`);

  const [cashDocs, orderDocs] = await Promise.all([
    db
      .collection("cash")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
    db
      .collection("orders")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
  ]);

  const existingNumbers: string[] = [];
  for (const doc of cashDocs) {
    const num = normalizeBillNumber((doc as Record<string, unknown>).billNumber);
    if (num) existingNumbers.push(num);
  }
  for (const doc of orderDocs) {
    const num = normalizeBillNumber((doc as Record<string, unknown>).billNumber);
    if (num) existingNumbers.push(num);
  }

  return computeNextSequentialBillNumber(billRef, existingNumbers);
}

/** Lists all billable days for a client, grouped by `Europe/Madrid` calendar date (newest first). */
export function fetchDesktopClientBillDays(
  db: Db,
  clientId: string,
  options: { billTokens: BillTokenService },
): ResultAsync<DesktopClientBillDaysResponse, ApiError> {
  const cleanClientId = clientId.trim();
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1 } }),
      db
        .collection("cash")
        .find({
          ...buildClientIdMatch(cleanClientId),
          isDeposit: { $ne: true },
        })
        .sort({ date: -1 })
        .toArray(),
    ]),
    "Failed to load client billable days",
  ).andThen(([clientDoc, rawCashDocs]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-bills",
        }),
      );
    }

    const rows: RawCashRowForGrouping[] = rawCashDocs.map((doc) => {
      const r = doc as Record<string, unknown>;
      return {
        date: typeof r.date === "number" ? r.date : Number.NaN,
        amount: typeof r.amount === "number" ? r.amount : 0,
        description: typeof r.description === "string" ? r.description : "",
        user: r.user,
        billNumber: r.billNumber,
        billInfo: r.billInfo,
        isDeposit: r.isDeposit,
      };
    });

    const { days, lastBillInfo } = groupClientCashRowsByDay(
      cleanClientId,
      rows,
      options.billTokens,
    );
    return okAsync(
      desktopClientBillDaysResponseSchema.parse({
        clientId: cleanClientId,
        days,
        lastBillInfo,
      }),
    );
  });
}

/** Saves/updates `billInfo` and assigns a sequential `billNumber` (if missing) for a client's day. */
export function saveDesktopClientBill(
  db: Db,
  input: DesktopSaveClientBillInput,
  options: { billTokens: BillTokenService },
): ResultAsync<DesktopSaveClientBillResponse, ApiError> {
  const cleanClientId = input.clientId.trim();
  const { dayStartMs, dayEndMs } = getMadridDayRange(input.dateStr);

  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1 } }),
      db
        .collection("cash")
        .find({
          ...buildClientIdMatch(cleanClientId),
          isDeposit: { $ne: true },
          date: { $gte: dayStartMs, $lte: dayEndMs },
        })
        .sort({ date: 1 })
        .toArray(),
    ]),
    "Failed to load client cash entries for invoice",
  ).andThen(([clientDoc, entries]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-bills",
        }),
      );
    }

    if (entries.length === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "No hay movimientos de caja para este cliente en esa fecha",
          service: "desktop-bills",
        }),
      );
    }

    const existingBillNumber = entries
      .map((entry) => normalizeBillNumber((entry as Record<string, unknown>).billNumber))
      .find((value): value is string => Boolean(value));

    const primaryCenterId = normalizeCenterId((entries[0] as Record<string, unknown>).user);
    const entryIds = entries.map((entry) => entry._id);

    const resolveBillNumber = existingBillNumber
      ? okAsync(existingBillNumber)
      : fromMongoPromise(
          generateNextBillNumberForCenter(db, primaryCenterId),
          "Failed to generate sequential invoice number",
        );

    return resolveBillNumber.andThen((billNumber) => {
      const billInfo: DesktopBillInfo = {
        name: input.billInfo.name.trim(),
        nif: input.billInfo.nif.trim(),
        address: input.billInfo.address.trim(),
        city: input.billInfo.city.trim(),
        cap: input.billInfo.cap.trim(),
      };

      return fromMongoPromise(
        db
          .collection("cash")
          .updateMany({ _id: { $in: entryIds } }, { $set: { billNumber, billInfo } }),
        "Failed to persist invoice details",
      ).map(() => {
        const token = options.billTokens.signToken(cleanClientId, input.dateStr);
        const previewPath = buildSignedBillPdfPath(cleanClientId, input.dateStr, token, false);
        const downloadPath = buildSignedBillPdfPath(cleanClientId, input.dateStr, token, true);

        let totalAmountEur = 0;
        let earliestMs = Number.POSITIVE_INFINITY;
        for (const entry of entries) {
          const row = entry as Record<string, unknown>;
          const amount =
            typeof row.amount === "number" && Number.isFinite(row.amount) ? row.amount : 0;
          const ts =
            typeof row.date === "number" && Number.isFinite(row.date) ? row.date : dayStartMs;
          totalAmountEur = roundCurrency(totalAmountEur + amount);
          earliestMs = Math.min(earliestMs, ts);
        }

        const day = desktopClientBillDaySchema.parse({
          dateStr: input.dateStr,
          timestampMs: Number.isFinite(earliestMs) ? earliestMs : dayStartMs,
          totalAmountEur,
          billNumber,
          billInfo,
          entriesCount: entries.length,
          centerId: primaryCenterId,
          previewPath,
        });

        return desktopSaveClientBillResponseSchema.parse({
          day,
          previewPath,
          downloadPath,
        });
      });
    });
  });
}

export interface ClientBillPdfData {
  billNumber: string;
  dateStr: string;
  billInfo: DesktopBillInfo;
  items: BillPdfLineItem[];
  totalAmountEur: number;
}

/** Fetches the persisted invoice data required to render a client day invoice PDF. */
export async function fetchDesktopClientBillPdfData(
  db: Db,
  clientId: string,
  dateStr: string,
): Promise<ClientBillPdfData | null> {
  const cleanClientId = clientId.trim();
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const entries = await db
    .collection("cash")
    .find({
      ...buildClientIdMatch(cleanClientId),
      isDeposit: { $ne: true },
      date: { $gte: dayStartMs, $lte: dayEndMs },
    })
    .sort({ date: 1 })
    .toArray();

  if (entries.length === 0) return null;

  let billNumber: string | null = null;
  let billInfo: DesktopBillInfo | null = null;
  let totalAmountEur = 0;
  const items: BillPdfLineItem[] = [];

  for (const entry of entries) {
    const row = entry as Record<string, unknown>;
    const amount = typeof row.amount === "number" && Number.isFinite(row.amount) ? row.amount : 0;
    const description =
      typeof row.description === "string" && row.description.trim()
        ? row.description.trim()
        : "Servicios de estética";

    if (!billNumber) {
      billNumber = normalizeBillNumber(row.billNumber);
    }
    if (!billInfo) {
      billInfo = normalizeBillInfo(row.billInfo);
    }

    totalAmountEur = roundCurrency(totalAmountEur + amount);
    items.push({ description, amountEur: roundCurrency(amount) });
  }

  if (!billNumber || !isBillInfoComplete(billInfo)) {
    return null;
  }

  return {
    billNumber,
    dateStr,
    billInfo,
    items,
    totalAmountEur,
  };
}

/** Sends the `dayBill` invoice download link to the client's email and logs a `communications` entry. */
export function sendDesktopClientBillEmail(
  db: Db,
  input: DesktopSendClientBillEmailInput,
  options: {
    billTokens: BillTokenService;
    mailer?: AuthMailer;
    apiOrigin?: string;
    webOrigin?: string;
  },
): ResultAsync<DesktopSendClientBillEmailResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), {
        projection: { _id: 1, name: 1, surname: 1, email: 1 },
      }),
      fetchDesktopClientBillPdfData(db, cleanClientId, input.dateStr),
    ]),
    "Failed to prepare client invoice email",
  ).andThen(([clientDoc, billData]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-bills",
        }),
      );
    }

    const clientEmail =
      typeof clientDoc.email === "string" ? clientDoc.email.trim().toLowerCase() : "";
    if (!clientEmail || !clientEmail.includes("@")) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "El cliente no tiene un correo electrónico válido",
          service: "desktop-bills",
        }),
      );
    }

    if (!billData) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Guarda primero los datos de facturación antes de enviar la factura",
          service: "desktop-bills",
        }),
      );
    }

    const token = options.billTokens.signToken(cleanClientId, input.dateStr);
    const origin = stripTrailingSlashes(
      options.apiOrigin ?? options.webOrigin ?? "http://localhost:4000",
    );
    const pdfUrl = `${origin}${buildSignedBillPdfPath(cleanClientId, input.dateStr, token, true)}`;

    const clientName =
      typeof clientDoc.name === "string" && clientDoc.name.trim()
        ? clientDoc.name.trim()
        : billData.billInfo.name;

    const emailPayload = buildDayBillEmailMessage({
      email: clientEmail,
      name: clientName,
      billNumber: billData.billNumber,
      dateStr: input.dateStr,
      totalAmountEur: billData.totalAmountEur,
      pdfUrl,
    });

    const sendPromise = options.mailer ? options.mailer.sendEmail(emailPayload) : Promise.resolve();

    return fromMongoPromise(sendPromise, "Failed to send invoice email").andThen(() => {
      const communicationId = new ObjectId();
      const doc = {
        _id: communicationId,
        type: "email" as const,
        action: "dayBill" as const,
        data: {
          email: clientEmail,
          name: clientName,
          subject: emailPayload.subject,
          url: pdfUrl,
          billNumber: billData.billNumber,
          dateStr: input.dateStr,
        },
        clientId: asIdString(clientDoc._id) || cleanClientId,
        date: Date.now(),
        sent: true,
      };

      return fromMongoPromise(
        db.collection("communications").insertOne(doc),
        "Failed to record invoice email communication",
      ).map(() =>
        desktopSendClientBillEmailResponseSchema.parse({
          sent: true,
          email: clientEmail,
          billNumber: billData.billNumber,
          pdfUrl,
          communicationId: communicationId.toHexString(),
        }),
      );
    });
  });
}
