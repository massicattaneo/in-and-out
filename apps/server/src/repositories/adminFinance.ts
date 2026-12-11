import {
  adminBbvaEntrySchema,
  adminBbvaListResponseSchema,
  adminBbvaUploadResponseSchema,
  bbvaEntryTypeSchema,
  legacyCenterIdSchema,
  type AdminBbvaEntry,
  type AdminBbvaListResponse,
  type AdminBbvaUploadResponse,
  type AdminFinancePeriodInput,
  type ApiError,
  type BbvaEntryType,
  type LegacyCenterId,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { ObjectId, type Db } from "mongodb";
import { okAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import { buildBbvaEntryKey, parseBbvaCsvBuffer, type ParsedBbvaEntry } from "./bbvaParser.js";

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

function normalizeBbvaType(value: unknown, amount: number): BbvaEntryType {
  const parsed = bbvaEntryTypeSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return amount > 0 ? "generic-deposit" : "generic-payment";
}

function normalizeUser(value: unknown): LegacyCenterId | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeBbvaDoc(doc: Record<string, unknown>): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : NaN;
  const amount = typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  return adminBbvaEntrySchema.parse({
    id,
    date,
    description: typeof doc.description === "string" ? doc.description : "",
    amount,
    type: normalizeBbvaType(doc.type, amount),
    user: normalizeUser(doc.user),
  });
}

function formatShortDateEs(timestampMs: number): string {
  const d = new Date(timestampMs);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function listAdminBbvaEntries(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminBbvaListResponse, ApiError> {
  return fromMongoPromise(
    db
      .collection<Record<string, unknown>>("bbva")
      .find({
        date: {
          $gte: input.fromMs,
          $lte: input.toMs,
        },
      })
      .sort({ date: 1 })
      .toArray(),
    "Failed to list BBVA entries",
  ).map((docs) => {
    const items: AdminBbvaEntry[] = [];
    for (const doc of docs) {
      const parsed = normalizeBbvaDoc(doc);
      if (parsed) items.push(parsed);
    }
    return adminBbvaListResponseSchema.parse({ items });
  });
}

export function importAdminBbvaCsvFiles(
  db: Db,
  buffers: readonly Buffer[],
): ResultAsync<AdminBbvaUploadResponse, ApiError> {
  const parsedEntries: ParsedBbvaEntry[] = [];
  for (const buffer of buffers) {
    parsedEntries.push(...parseBbvaCsvBuffer(buffer));
  }

  if (parsedEntries.length === 0) {
    return okAsync(
      adminBbvaUploadResponseSchema.parse({
        total: 0,
        inserted: 0,
        skipped: 0,
      }),
    );
  }

  let minDate = parsedEntries[0]!.date;
  let maxDate = parsedEntries[0]!.date;
  for (const entry of parsedEntries) {
    if (entry.date < minDate) minDate = entry.date;
    if (entry.date > maxDate) maxDate = entry.date;
  }

  return fromMongoPromise(
    db
      .collection<Record<string, unknown>>("bbva")
      .find({
        date: {
          $gte: minDate,
          $lte: maxDate,
        },
      })
      .toArray(),
    "Failed to query existing BBVA entries",
  ).andThen((existingDocs) => {
    const seenKeys = new Set<string>();
    for (const doc of existingDocs) {
      const normalized = normalizeBbvaDoc(doc);
      if (normalized) {
        seenKeys.add(
          buildBbvaEntryKey({
            date: normalized.date,
            description: normalized.description,
            amount: normalized.amount,
            type: normalized.type,
            user: normalized.user,
          }),
        );
      }
    }

    const toInsert: Array<ParsedBbvaEntry & { _id: ObjectId }> = [];
    let skipped = 0;

    for (const entry of parsedEntries) {
      const key = buildBbvaEntryKey(entry);
      if (seenKeys.has(key)) {
        skipped += 1;
      } else {
        seenKeys.add(key);
        toInsert.push({
          _id: new ObjectId(),
          ...entry,
        });
      }
    }

    if (toInsert.length === 0) {
      return okAsync(
        adminBbvaUploadResponseSchema.parse({
          total: parsedEntries.length,
          inserted: 0,
          skipped,
        }),
      );
    }

    return fromMongoPromise(
      db.collection("bbva").insertMany(toInsert),
      "Failed to insert BBVA entries",
    ).map(() =>
      adminBbvaUploadResponseSchema.parse({
        total: parsedEntries.length,
        inserted: toInsert.length,
        skipped,
      }),
    );
  });
}

export async function buildAdminBbvaXlsxBuffer(
  entries: readonly AdminBbvaEntry[],
  checkedIds: readonly string[],
): Promise<Buffer> {
  const checkedSet = new Set(checkedIds);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Gastos BBVA");

  sheet.columns = [
    { header: "FECHA", key: "fecha", width: 16 },
    { header: "TIPOLOGIA", key: "tipologia", width: 24 },
    { header: "DESCRIPCION", key: "descripcion", width: 60 },
    { header: "EURO", key: "euro", width: 14 },
    { header: "MARCADO", key: "marcado", width: 12 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

  const sorted = [...entries].sort((a, b) => a.date - b.date);
  for (const entry of sorted) {
    sheet.addRow({
      fecha: formatShortDateEs(entry.date),
      tipologia: entry.type,
      descripcion: entry.description,
      euro: entry.amount,
      marcado: checkedSet.has(entry.id) ? "X" : "",
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildAdminBbvaExportFilename(periodLabel?: string): string {
  const sanitized = (periodLabel ?? "")
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s._-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return sanitized ? `Gastos BBVA In&Out ${sanitized}.xlsx` : "Gastos BBVA In&Out.xlsx";
}
