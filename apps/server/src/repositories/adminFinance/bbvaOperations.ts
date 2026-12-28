import {
  adminBbvaListResponseSchema,
  adminBbvaUploadResponseSchema,
  adminReclassifyBbvaResponseSchema,
  type AdminBbvaEntry,
  type AdminBbvaListResponse,
  type AdminBbvaUploadResponse,
  type AdminFinancePeriodInput,
  type AdminReclassifyBbvaResponse,
  type ApiError,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { ObjectId, type Db } from "mongodb";
import { okAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  buildBbvaEntryKey,
  classifyBbvaEntry,
  parseBbvaCsvBuffer,
  type ParsedBbvaEntry,
} from "../bbvaParser.js";
import { loadLinkedSupplierInvoicesMap } from "../emailInvoiceSync.js";
import {
  buildBbvaAmountsMap,
  collectLinkedInvoiceIdsFromDocs,
  fetchUserVatRules,
  fetchWorkerFullNames,
  normalizeBbvaDoc,
  normalizeBbvaType,
} from "./bbvaNormalization.js";
import {
  asIdString,
  buildMongoIdFilter,
  formatShortDateEs,
  ONE_DAY_MS,
  parseFiniteNumber,
} from "./mongoFilters.js";

export function listAdminBbvaEntries(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminBbvaListResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const [docs, userRules, workerFullNames] = await Promise.all([
        db
          .collection<Record<string, unknown>>("bbva")
          .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
          .sort({ date: 1 })
          .toArray(),
        fetchUserVatRules(db),
        fetchWorkerFullNames(db),
      ]);
      const linkedIds = collectLinkedInvoiceIdsFromDocs(docs);
      const linkedInvoicesById = await loadLinkedSupplierInvoicesMap(db, linkedIds);
      const bbvaAmountsById = buildBbvaAmountsMap(docs);
      return { docs, userRules, workerFullNames, linkedInvoicesById, bbvaAmountsById };
    })(),
    "Failed to list BBVA entries",
  ).map(({ docs, userRules, workerFullNames, linkedInvoicesById, bbvaAmountsById }) => {
    const items: AdminBbvaEntry[] = [];
    for (const doc of docs) {
      const parsed = normalizeBbvaDoc(doc, {
        userRules,
        linkedInvoicesById,
        bbvaAmountsById,
        workerFullNames,
      });
      if (parsed) items.push(parsed);
    }
    return adminBbvaListResponseSchema.parse({ items });
  });
}

function parseBbvaCsvBuffers(
  buffers: readonly Buffer[],
  workerFullNames: readonly string[],
): ParsedBbvaEntry[] {
  const parsedEntries: ParsedBbvaEntry[] = [];
  for (const buffer of buffers) {
    parsedEntries.push(...parseBbvaCsvBuffer(buffer, { workerFullNames }));
  }
  return parsedEntries;
}

function computeBbvaDateWindow(entries: readonly ParsedBbvaEntry[]): {
  minDate: number;
  maxDate: number;
} {
  let minDate = entries[0]!.date;
  let maxDate = entries[0]!.date;
  for (const entry of entries) {
    const candidateMin = Math.min(entry.date, entry.rawDate ?? entry.date);
    const candidateMax = Math.max(entry.date, entry.rawDate ?? entry.date);
    if (candidateMin < minDate) minDate = candidateMin;
    if (candidateMax > maxDate) maxDate = candidateMax;
  }
  return { minDate, maxDate };
}

function buildExistingBbvaKeySet(existingDocs: readonly Record<string, unknown>[]): Set<string> {
  const seenKeys = new Set<string>();
  for (const doc of existingDocs) {
    const normalized = normalizeBbvaDoc(doc);
    if (!normalized) continue;
    const rawDate = parseFiniteNumber(doc.rawDate) ?? undefined;
    seenKeys.add(
      buildBbvaEntryKey({
        date: normalized.date,
        rawDate,
        description: normalized.description,
        amount: normalized.amount,
      }),
    );
    // Also index by shifted date for legacy docs imported without rawDate
    seenKeys.add(
      buildBbvaEntryKey({
        date: normalized.date,
        description: normalized.description,
        amount: normalized.amount,
      }),
    );
  }
  return seenKeys;
}

function partitionNewBbvaEntries(
  parsedEntries: readonly ParsedBbvaEntry[],
  seenKeys: Set<string>,
): { toInsert: Array<ParsedBbvaEntry & { _id: ObjectId }>; skipped: number } {
  const toInsert: Array<ParsedBbvaEntry & { _id: ObjectId }> = [];
  let skipped = 0;

  for (const entry of parsedEntries) {
    const key = buildBbvaEntryKey(entry);
    const shiftedKey = buildBbvaEntryKey({
      date: entry.date,
      description: entry.description,
      amount: entry.amount,
    });
    if (seenKeys.has(key) || seenKeys.has(shiftedKey)) {
      skipped += 1;
      continue;
    }
    seenKeys.add(key);
    seenKeys.add(shiftedKey);
    toInsert.push({ _id: new ObjectId(), ...entry });
  }
  return { toInsert, skipped };
}

function insertDeduplicatedBbvaEntries(
  db: Db,
  parsedEntries: readonly ParsedBbvaEntry[],
  existingDocs: readonly Record<string, unknown>[],
): ResultAsync<AdminBbvaUploadResponse, ApiError> {
  const seenKeys = buildExistingBbvaKeySet(existingDocs);
  const { toInsert, skipped } = partitionNewBbvaEntries(parsedEntries, seenKeys);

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
}

export function importAdminBbvaCsvFiles(
  db: Db,
  buffers: readonly Buffer[],
): ResultAsync<AdminBbvaUploadResponse, ApiError> {
  return fromMongoPromise(
    fetchWorkerFullNames(db),
    "Failed to load workers for BBVA classification",
  ).andThen((workerFullNames) => {
    const parsedEntries = parseBbvaCsvBuffers(buffers, workerFullNames);
    if (parsedEntries.length === 0) {
      return okAsync(adminBbvaUploadResponseSchema.parse({ total: 0, inserted: 0, skipped: 0 }));
    }

    const { minDate, maxDate } = computeBbvaDateWindow(parsedEntries);
    return fromMongoPromise(
      db
        .collection<Record<string, unknown>>("bbva")
        .find({
          date: {
            $gte: minDate - 15 * ONE_DAY_MS,
            $lte: maxDate + 15 * ONE_DAY_MS,
          },
        })
        .toArray(),
      "Failed to query existing BBVA entries",
    ).andThen((existingDocs) => insertDeduplicatedBbvaEntries(db, parsedEntries, existingDocs));
  });
}

const SHIFTED_BBVA_TYPES = new Set(["salary-payment", "pos-deposit"]);

function parseReclassifiableBbvaFields(doc: Record<string, unknown>): {
  id: string;
  currentDate: number;
  amount: number;
  rawDate: number;
  description: string;
} | null {
  if (doc.manualType === true) return null;
  const id = asIdString(doc._id);
  const currentDate = parseFiniteNumber(doc.date);
  const amount = parseFiniteNumber(doc.amount);
  if (!id || currentDate === null || amount === null) return null;
  return {
    id,
    currentDate,
    amount,
    rawDate: parseFiniteNumber(doc.rawDate) ?? currentDate,
    description: typeof doc.description === "string" ? doc.description : "",
  };
}

function computeBbvaReclassificationUpdate(
  doc: Record<string, unknown>,
  workerFullNames: readonly string[],
): {
  id: string;
  setFields: Record<string, unknown>;
  detectedSalary: boolean;
} | null {
  const fields = parseReclassifiableBbvaFields(doc);
  if (!fields) return null;

  const currentType = normalizeBbvaType(doc.type, fields.amount);
  const reclassified = classifyBbvaEntry(
    { date: fields.rawDate, description: fields.description, amount: fields.amount },
    { workerFullNames },
  );

  const typeChanged = reclassified.type !== currentType;
  // Only apply date shift when reclassifying into a shifted category to avoid double-shifting legacy rows
  const nextDate =
    typeChanged && SHIFTED_BBVA_TYPES.has(reclassified.type)
      ? reclassified.date
      : fields.currentDate;
  if (!typeChanged && nextDate === fields.currentDate) return null;

  return {
    id: fields.id,
    setFields: {
      type: reclassified.type,
      user: reclassified.user,
      date: nextDate,
      rawDate: fields.rawDate,
    },
    detectedSalary: reclassified.type === "salary-payment" && currentType !== "salary-payment",
  };
}

/**
 * Re-runs the latest BBVA classification rules (including worker fullName matching for salary
 * transfers) over all BBVA entries in the selected period without overwriting manual overrides
 * or reconciled/VAT metadata.
 */
export function reclassifyAdminBbvaEntries(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminReclassifyBbvaResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const [docs, workerFullNames] = await Promise.all([
        db
          .collection<Record<string, unknown>>("bbva")
          .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
          .toArray(),
        fetchWorkerFullNames(db),
      ]);

      let updated = 0;
      let detectedSalaries = 0;
      for (const doc of docs) {
        const change = computeBbvaReclassificationUpdate(doc, workerFullNames);
        if (!change) continue;
        await db.collection("bbva").updateOne(buildMongoIdFilter(change.id), {
          $set: change.setFields,
        });
        updated += 1;
        if (change.detectedSalary) detectedSalaries += 1;
      }

      return adminReclassifyBbvaResponseSchema.parse({
        scanned: docs.length,
        updated,
        detectedSalaries,
      });
    })(),
    "Failed to reclassify BBVA entries",
  );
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
    { header: "DESCRIPCION", key: "descripcion", width: 55 },
    { header: "EURO", key: "euro", width: 14 },
    { header: "PERFIL IVA", key: "perfilIva", width: 22 },
    { header: "BASE IMP.", key: "baseImp", width: 14 },
    { header: "IVA", key: "iva", width: 12 },
    { header: "IRPF", key: "irpf", width: 12 },
    { header: "ORIGEN", key: "origen", width: 14 },
    { header: "MARCADO", key: "marcado", width: 12 },
    { header: "CATEGORIA", key: "categoria", width: 22 },
    { header: "PROVEEDOR", key: "proveedor", width: 28 },
    { header: "NOTA", key: "nota", width: 32 },
  ];

  sheet.getRow(1).font = { bold: true };

  const sorted = [...entries].sort((a, b) => a.date - b.date);
  for (const entry of sorted) {
    sheet.addRow({
      fecha: formatShortDateEs(entry.date),
      tipologia: entry.type,
      descripcion: entry.description,
      euro: entry.amount,
      perfilIva: entry.vatProfile,
      baseImp: entry.vatBaseEur,
      iva: entry.vatAmountEur,
      irpf: entry.irpfAmountEur,
      origen: entry.vatSource,
      marcado: entry.reconciled || checkedSet.has(entry.id) ? "X" : "",
      categoria: entry.expenseCategory,
      proveedor: entry.supplierName,
      nota: entry.supplierNote ?? "",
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
