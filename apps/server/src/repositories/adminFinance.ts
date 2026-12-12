import {
  adminBbvaEntrySchema,
  adminBbvaListResponseSchema,
  adminBbvaUploadResponseSchema,
  adminBenefitsResponseSchema,
  adminGenerateBillsResponseSchema,
  adminQuarterComparisonResponseSchema,
  adminQuarterPreviewResponseSchema,
  adminQuarterTaxSettingsSchema,
  adminReclassifyBbvaResponseSchema,
  adminVatRuleSchema,
  adminVatRulesListResponseSchema,
  apiError,
  bbvaEntryTypeSchema,
  bbvaExpenseCategorySchema,
  bbvaVatProfileSchema,
  legacyCenterIdSchema,
  type AdminBbvaEntry,
  type AdminBbvaListResponse,
  type AdminBbvaUploadResponse,
  type AdminBenefitsInput,
  type AdminBenefitsResponse,
  type AdminComparisonPeriod,
  type AdminDeleteVatRuleInput,
  type AdminFinancePeriodInput,
  type AdminGenerateBillsInput,
  type AdminGenerateBillsResponse,
  type AdminQuarterComparisonInput,
  type AdminQuarterComparisonResponse,
  type AdminQuarterPreviewInput,
  type AdminQuarterPreviewResponse,
  type AdminQuarterTaxSettings,
  type AdminReclassifyBbvaResponse,
  type AdminUpdateBbvaEntryTaxInput,
  type AdminUpdateQuarterTaxSettingsInput,
  type AdminUpsertVatRuleInput,
  type AdminVatRule,
  type AdminVatRulesListResponse,
  type ApiError,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
  type LegacyCenterId,
} from "@in-and-out/domain";
import ExcelJS from "exceljs";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import {
  buildBbvaEntryKey,
  classifyBbvaEntry,
  parseBbvaCsvBuffer,
  type ParsedBbvaEntry,
} from "./bbvaParser.js";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";
import { computeNextSequentialBillNumber } from "./desktopBills.js";
import { loadLinkedSupplierInvoicesMap } from "./emailInvoiceSync.js";
import { computeBbvaExpenseMeta } from "./expenseClassifier.js";
import {
  BUILTIN_VAT_RULES,
  computeBbvaEntryTax,
  type LinkedSupplierInvoiceTax,
  computeQuarterVatSummary,
  roundCurrency,
  type PersistedBbvaTaxFields,
} from "./vatCalculator.js";

const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BILL_REF = "14";
const CARD_PAYMENT_TYPES = new Set(["tarjeta", "stripe", "sabadell"]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeBillNumber(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value) && value !== 0) return String(value);
  return null;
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

function normalizeOptionalVatProfile(value: unknown): BbvaVatProfile | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaVatProfileSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeOptionalExpenseCategory(value: unknown): BbvaExpenseCategory | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaExpenseCategorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeVatRuleDoc(doc: Record<string, unknown>): AdminVatRule | null {
  const id = asIdString(doc._id);
  const pattern = typeof doc.pattern === "string" ? doc.pattern.trim() : "";
  const vatProfile = normalizeOptionalVatProfile(doc.vatProfile);
  if (!id || pattern.length < 2 || !vatProfile) return null;

  return adminVatRuleSchema.parse({
    id,
    pattern,
    vatProfile,
    expenseCategory: normalizeOptionalExpenseCategory(doc.expenseCategory),
    label: typeof doc.label === "string" ? doc.label.trim() : "",
    isBuiltin: false,
    priority: typeof doc.priority === "number" && Number.isFinite(doc.priority) ? doc.priority : 100,
  });
}

async function fetchUserVatRules(db: Db): Promise<AdminVatRule[]> {
  const docs = await db
    .collection<Record<string, unknown>>("vat_rules")
    .find({})
    .sort({ priority: 1 })
    .toArray();
  const rules: AdminVatRule[] = [];
  for (const doc of docs) {
    const parsed = normalizeVatRuleDoc(doc);
    if (parsed) rules.push(parsed);
  }
  return rules;
}

function extractPersistedTaxFields(doc: Record<string, unknown>): PersistedBbvaTaxFields {
  return {
    reconciled: doc.reconciled === true,
    manualVatProfile: normalizeOptionalVatProfile(doc.manualVatProfile),
    customBaseEur:
      typeof doc.customBaseEur === "number" && Number.isFinite(doc.customBaseEur)
        ? doc.customBaseEur
        : null,
    customVatEur:
      typeof doc.customVatEur === "number" && Number.isFinite(doc.customVatEur)
        ? doc.customVatEur
        : null,
    supplierNote: typeof doc.supplierNote === "string" ? doc.supplierNote : null,
    linkedInvoiceId: typeof doc.linkedInvoiceId === "string" ? doc.linkedInvoiceId : null,
  };
}

function normalizeBbvaDoc(
  doc: Record<string, unknown>,
  userRules: readonly AdminVatRule[] = [],
  linkedInvoicesById?: ReadonlyMap<string, LinkedSupplierInvoiceTax>,
): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : NaN;
  const amount = typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  const description = typeof doc.description === "string" ? doc.description : "";
  const type = normalizeBbvaType(doc.type, amount);
  const persisted = extractPersistedTaxFields(doc);
  const linkedInvoice =
    persisted.linkedInvoiceId && linkedInvoicesById
      ? linkedInvoicesById.get(persisted.linkedInvoiceId) ?? null
      : null;
  const tax = computeBbvaEntryTax(
    { amount, type, description },
    persisted,
    userRules,
    linkedInvoice,
  );
  const expenseMeta = computeBbvaExpenseMeta(
    { amount, type, description },
    {
      manualExpenseCategory: normalizeOptionalExpenseCategory(doc.manualExpenseCategory),
      supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
    },
    userRules,
  );

  return adminBbvaEntrySchema.parse({
    id,
    date,
    description,
    amount,
    type,
    user: normalizeUser(doc.user),
    ...tax,
    ...expenseMeta,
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
    (async () => {
      const [docs, userRules] = await Promise.all([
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
        fetchUserVatRules(db),
      ]);
      const linkedIds = docs
        .map((d) => (typeof d.linkedInvoiceId === "string" ? d.linkedInvoiceId : ""))
        .filter(Boolean);
      const linkedInvoicesById = await loadLinkedSupplierInvoicesMap(db, linkedIds);
      return { docs, userRules, linkedInvoicesById };
    })(),
    "Failed to list BBVA entries",
  ).map(({ docs, userRules, linkedInvoicesById }) => {
    const items: AdminBbvaEntry[] = [];
    for (const doc of docs) {
      const parsed = normalizeBbvaDoc(doc, userRules, linkedInvoicesById);
      if (parsed) items.push(parsed);
    }
    return adminBbvaListResponseSchema.parse({ items });
  });
}

async function fetchWorkerFullNames(db: Db): Promise<string[]> {
  const docs = await db
    .collection<Record<string, unknown>>("workers")
    .find({}, { projection: { fullName: 1, label: 1 } })
    .toArray();
  const names: string[] = [];
  for (const doc of docs) {
    if (typeof doc.fullName === "string" && doc.fullName.trim()) {
      names.push(doc.fullName.trim());
    }
  }
  return names;
}

export function importAdminBbvaCsvFiles(
  db: Db,
  buffers: readonly Buffer[],
): ResultAsync<AdminBbvaUploadResponse, ApiError> {
  return fromMongoPromise(
    fetchWorkerFullNames(db),
    "Failed to load workers for BBVA classification",
  ).andThen((workerFullNames) => {
    const parsedEntries: ParsedBbvaEntry[] = [];
    for (const buffer of buffers) {
      parsedEntries.push(...parseBbvaCsvBuffer(buffer, { workerFullNames }));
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
      const candidateMin = Math.min(entry.date, entry.rawDate ?? entry.date);
      const candidateMax = Math.max(entry.date, entry.rawDate ?? entry.date);
      if (candidateMin < minDate) minDate = candidateMin;
      if (candidateMax > maxDate) maxDate = candidateMax;
    }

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
    ).andThen((existingDocs) => {
      const seenKeys = new Set<string>();
      for (const doc of existingDocs) {
        const normalized = normalizeBbvaDoc(doc);
        if (normalized) {
          const rawDate =
            typeof doc.rawDate === "number" && Number.isFinite(doc.rawDate)
              ? doc.rawDate
              : undefined;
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
      }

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
        } else {
          seenKeys.add(key);
          seenKeys.add(shiftedKey);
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
  });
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
          .find({
            date: {
              $gte: input.fromMs,
              $lte: input.toMs,
            },
          })
          .toArray(),
        fetchWorkerFullNames(db),
      ]);

      let updated = 0;
      let detectedSalaries = 0;

      for (const doc of docs) {
        if (doc.manualType === true) continue;
        const id = asIdString(doc._id);
        const currentDate =
          typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : NaN;
        const amount =
          typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : NaN;
        if (!id || !Number.isFinite(currentDate) || !Number.isFinite(amount)) continue;

        const rawDate =
          typeof doc.rawDate === "number" && Number.isFinite(doc.rawDate)
            ? doc.rawDate
            : currentDate;
        const description = typeof doc.description === "string" ? doc.description : "";
        const currentType = normalizeBbvaType(doc.type, amount);

        const reclassified = classifyBbvaEntry(
          { date: rawDate, description, amount },
          { workerFullNames },
        );

        const typeChanged = reclassified.type !== currentType;
        // Only apply date shift when reclassifying into a shifted category to avoid double-shifting legacy rows
        const nextDate =
          typeChanged && (reclassified.type === "salary-payment" || reclassified.type === "pos-deposit")
            ? reclassified.date
            : currentDate;

        if (typeChanged || nextDate !== currentDate) {
          await db.collection("bbva").updateOne(buildMongoIdFilter(id), {
            $set: {
              type: reclassified.type,
              user: reclassified.user,
              date: nextDate,
              rawDate,
            },
          });
          updated += 1;
          if (reclassified.type === "salary-payment" && currentType !== "salary-payment") {
            detectedSalaries += 1;
          }
        }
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

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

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

export interface FinanceCashRow {
  id: string;
  date: number;
  amount: number;
  type: "tarjeta" | "efectivo" | "stripe" | "sabadell";
  user: LegacyCenterId;
  clientId: string;
  description: string;
  billNumber: string | null;
  billInfo?: {
    name?: string;
    nif?: string;
    address?: string;
    city?: string;
    cap?: string;
  };
}

export interface FinanceCenterInfo {
  id: LegacyCenterId;
  label: string;
  physical: boolean;
  closed: boolean;
  billRef?: string;
}

export interface FinanceClientRow {
  created: number;
  user: LegacyCenterId | null;
}

function normalizeCashRow(doc: Record<string, unknown>): FinanceCashRow | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : NaN;
  const amount = typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  const rawType = typeof doc.type === "string" ? doc.type : "";
  if (
    rawType !== "tarjeta" &&
    rawType !== "efectivo" &&
    rawType !== "stripe" &&
    rawType !== "sabadell"
  ) {
    return null;
  }

  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  const user: LegacyCenterId = parsedUser.success ? parsedUser.data : "salitre";

  const rawBillInfo =
    doc.billInfo && typeof doc.billInfo === "object"
      ? (doc.billInfo as Record<string, unknown>)
      : undefined;

  return {
    id,
    date,
    amount,
    type: rawType,
    user,
    clientId: asIdString(doc.clientId),
    description: typeof doc.description === "string" ? doc.description : "",
    billNumber: normalizeBillNumber(doc.billNumber),
    billInfo: rawBillInfo
      ? {
          name: typeof rawBillInfo.name === "string" ? rawBillInfo.name : undefined,
          nif: typeof rawBillInfo.nif === "string" ? rawBillInfo.nif : undefined,
          address: typeof rawBillInfo.address === "string" ? rawBillInfo.address : undefined,
          city: typeof rawBillInfo.city === "string" ? rawBillInfo.city : undefined,
          cap: typeof rawBillInfo.cap === "string" ? rawBillInfo.cap : undefined,
        }
      : undefined,
  };
}

function normalizeCenterInfo(doc: Record<string, unknown>): FinanceCenterInfo | null {
  const parsedId = legacyCenterIdSchema.safeParse(doc.id);
  if (!parsedId.success) return null;
  return {
    id: parsedId.data,
    label: typeof doc.label === "string" && doc.label.trim() ? doc.label.trim() : parsedId.data,
    physical: doc.physical !== false,
    closed: doc.closed === true,
    billRef: typeof doc.billRef === "string" ? doc.billRef.trim() : undefined,
  };
}

function selectCashEntriesToDeclare(
  candidates: readonly FinanceCashRow[],
  centers: readonly FinanceCenterInfo[],
  maxCashAmount: number,
  fromMs: number,
  toMs: number,
): FinanceCashRow[] {
  if (maxCashAmount < 0) return [];

  const positive = candidates.filter(
    (item) =>
      item.type === "efectivo" &&
      item.description !== BANK_DEPOSIT_DESCRIPTION &&
      item.amount > 0,
  );
  if (positive.length === 0) return [];

  const activeCenters = centers.filter((c) => !c.closed);
  const collected: FinanceCashRow[] = [];
  let amount = 0;

  while (amount <= maxCashAmount && positive.length > 0) {
    let collectedInPass = 0;
    let timestamp = fromMs;

    while (timestamp <= toMs && amount <= maxCashAmount && positive.length > 0) {
      const dayKey = getMadridDateParts(timestamp).dateStr;

      for (const center of activeCenters) {
        if (amount > maxCashAmount) break;
        const cashItem = positive.find(
          (item) => item.user === center.id && getMadridDateParts(item.date).dateStr === dayKey,
        );
        if (!cashItem) continue;

        const matchingItems = positive.filter((item) => {
          if (!cashItem.clientId) return item.id === cashItem.id;
          return (
            item.clientId === cashItem.clientId &&
            getMadridDateParts(item.date).dateStr === dayKey
          );
        });

        for (const match of matchingItems) {
          const idx = positive.findIndex((sub) => sub.id === match.id);
          if (idx !== -1) {
            const [removed] = positive.splice(idx, 1);
            if (removed) {
              amount += removed.amount;
              collected.push(removed);
              collectedInPass += 1;
            }
          }
        }
      }

      timestamp += ONE_DAY_MS;
    }

    if (collectedInPass === 0) break;
  }

  return collected;
}

/**
 * Pure server-side Modelo 303 & quarterly billing computation running deterministically
 * in `Europe/Madrid` time.
 */
export function computeQuarterPreviewData(params: {
  fromMs: number;
  toMs: number;
  centers: readonly FinanceCenterInfo[];
  bbva: readonly AdminBbvaEntry[];
  cash: readonly FinanceCashRow[];
  clients: readonly FinanceClientRow[];
  carryOverCreditEur?: number;
}): AdminQuarterPreviewResponse {
  const { fromMs, toMs, centers, bbva, cash, clients, carryOverCreditEur } = params;

  const validCash = cash.filter((item) => item.description !== BANK_DEPOSIT_DESCRIPTION);
  const preemitted = validCash.filter((item) => Boolean(item.billNumber));
  const preemittedIds = new Set(preemitted.map((item) => item.id));

  const bbvaCashAmount = bbva
    .filter((item) => item.type === "cash-deposit")
    .reduce((tot, item) => tot + item.amount, 0);

  const preemittedCashEur = preemitted
    .filter((item) => item.type === "efectivo")
    .reduce((tot, item) => tot + item.amount, 0);

  // Related to emitted: unemitted rows sharing same clientId + same Madrid day with a preemitted row
  const preemittedClientDayKeys = new Set<string>();
  for (const item of preemitted) {
    if (item.clientId) {
      preemittedClientDayKeys.add(`${item.clientId}|${getMadridDateParts(item.date).dateStr}`);
    }
  }

  const relatedToUpdate: FinanceCashRow[] = [];
  const seenRelatedIds = new Set<string>();
  for (const item of validCash) {
    if (preemittedIds.has(item.id) || seenRelatedIds.has(item.id)) continue;
    if (!item.clientId) continue;
    const key = `${item.clientId}|${getMadridDateParts(item.date).dateStr}`;
    if (preemittedClientDayKeys.has(key)) {
      seenRelatedIds.add(item.id);
      relatedToUpdate.push(item);
    }
  }

  const toCash = validCash
    .filter((item) => !preemittedIds.has(item.id))
    .sort((first, second) => {
      if (first.clientId && !second.clientId) return -1;
      if (!first.clientId && second.clientId) return 1;
      return 0;
    });

  const maxCashAmount = bbvaCashAmount - preemittedCashEur;
  const cashPreview = selectCashEntriesToDeclare(toCash, centers, maxCashAmount, fromMs, toMs);
  const cardPreview = toCash.filter(
    (item) => CARD_PAYMENT_TYPES.has(item.type) && item.amount > 0,
  );

  const allBills = [...preemitted, ...cashPreview, ...cardPreview];
  const inputsEur = roundCurrency(allBills.reduce((tot, item) => tot + item.amount, 0));

  const activeCenters = centers.filter((c) => !c.closed);
  const centersBreakdown = activeCenters.map((center) => {
    const cardEur = roundCurrency(
      allBills
        .filter((item) => item.user === center.id && CARD_PAYMENT_TYPES.has(item.type))
        .reduce((tot, item) => tot + item.amount, 0),
    );
    const cashEur = roundCurrency(
      allBills
        .filter((item) => item.user === center.id && item.type === "efectivo")
        .reduce((tot, item) => tot + item.amount, 0),
    );
    const newClientsCount = clients.filter(
      (cli) => cli.created >= fromMs && cli.created <= toMs && cli.user === center.id,
    ).length;

    return {
      centerId: center.id,
      label: center.label,
      cardEur,
      cashEur,
      newClientsCount,
    };
  });

  const totalCardEur = roundCurrency(
    allBills
      .filter((item) => CARD_PAYMENT_TYPES.has(item.type))
      .reduce((tot, item) => tot + item.amount, 0),
  );
  const totalCashEur = roundCurrency(
    allBills
      .filter((item) => item.type === "efectivo")
      .reduce((tot, item) => tot + item.amount, 0),
  );
  const totalNewClients = clients.filter(
    (cli) => cli.created >= fromMs && cli.created <= toMs,
  ).length;

  const negativeBbva = bbva.filter((item) => item.amount < 0);
  const socialSecurityEur = roundCurrency(
    negativeBbva
      .filter((item) => item.type === "social-security-payment")
      .reduce((tot, item) => tot - item.amount, 0),
  );
  const salariesEur = roundCurrency(
    negativeBbva
      .filter((item) => item.type === "salary-payment")
      .reduce((tot, item) => tot - item.amount, 0),
  );
  const taxesEur = roundCurrency(
    negativeBbva
      .filter((item) => item.type === "tax-payment")
      .reduce((tot, item) => tot - item.amount, 0),
  );

  const vatSummary = computeQuarterVatSummary({
    revenueRows: allBills,
    bbvaEntries: bbva,
    cashCardEur: totalCardEur,
    carryOverCreditEur,
  });

  const deductibleOutputsEur = vatSummary.soportado.totalGrossEur;
  const vatSubjectEur = roundCurrency(
    vatSummary.repercutido.baseEur - vatSummary.soportado.totalBaseEur,
  );
  const vatPayableEur = vatSummary.netVatPayableEur;

  const uniqueBillNumbers: string[] = [];
  const seenBillNumbers = new Set<string>();
  const sortedBills = [...allBills].sort((a, b) => a.date - b.date);
  for (const bill of sortedBills) {
    if (bill.billNumber && !seenBillNumbers.has(bill.billNumber)) {
      seenBillNumbers.add(bill.billNumber);
      uniqueBillNumbers.push(bill.billNumber);
    }
  }

  const toEmitIds = [...cashPreview, ...cardPreview].map((item) => item.id);

  return adminQuarterPreviewResponseSchema.parse({
    canPreview: relatedToUpdate.length === 0,
    preemittedCount: preemitted.length,
    relatedToUpdateIds: relatedToUpdate.map((item) => item.id),
    relatedToUpdateCount: relatedToUpdate.length,
    toEmitCount: toEmitIds.length,
    toEmitIds,
    allBillsCount: allBills.length,
    allBillNumbers: uniqueBillNumbers,
    centersBreakdown,
    totals: {
      cardEur: totalCardEur,
      cashEur: totalCashEur,
      inputsEur,
      newClientsCount: totalNewClients,
    },
    expensesByType: {
      socialSecurityEur,
      salariesEur,
      taxesEur,
      deductibleOutputsEur,
    },
    vatSubjectEur,
    vatPayableEur,
    vatSummary,
  });
}

export function getAdminQuarterPreview(
  db: Db,
  input: AdminQuarterPreviewInput,
): ResultAsync<AdminQuarterPreviewResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection<Record<string, unknown>>("centers").find({}).toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .sort({ date: 1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .sort({ date: 1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("users")
        .find(
          { created: { $gte: input.fromMs, $lte: input.toMs } },
          { projection: { created: 1, user: 1 } },
        )
        .toArray(),
      fetchUserVatRules(db),
      input.quarterKey
        ? db
            .collection<Record<string, unknown>>("quarter_tax_settings")
            .findOne({ quarterKey: input.quarterKey })
        : Promise.resolve(null),
    ]).then(async ([centerDocs, bbvaDocs, cashDocs, clientDocs, userRules, taxSettingsDoc]) => {
      const linkedIds = bbvaDocs
        .map((d) => (typeof d.linkedInvoiceId === "string" ? d.linkedInvoiceId : ""))
        .filter(Boolean);
      const linkedInvoicesById = await loadLinkedSupplierInvoicesMap(db, linkedIds);
      return [centerDocs, bbvaDocs, cashDocs, clientDocs, userRules, taxSettingsDoc, linkedInvoicesById] as const;
    }),
    "Failed to compute quarter billing preview",
  ).map(([centerDocs, bbvaDocs, cashDocs, clientDocs, userRules, taxSettingsDoc, linkedInvoicesById]) => {
    const centers: FinanceCenterInfo[] = [];
    for (const doc of centerDocs) {
      const c = normalizeCenterInfo(doc);
      if (c) centers.push(c);
    }

    const bbva: AdminBbvaEntry[] = [];
    for (const doc of bbvaDocs) {
      const b = normalizeBbvaDoc(doc, userRules, linkedInvoicesById);
      if (b) bbva.push(b);
    }

    const cash: FinanceCashRow[] = [];
    for (const doc of cashDocs) {
      const row = normalizeCashRow(doc);
      if (row) cash.push(row);
    }

    const clients: FinanceClientRow[] = [];
    for (const doc of clientDocs) {
      const created =
        typeof doc.created === "number" && Number.isFinite(doc.created) ? doc.created : NaN;
      if (!Number.isFinite(created)) continue;
      clients.push({
        created,
        user: normalizeUser(doc.user),
      });
    }

    const carryOverCreditEur =
      taxSettingsDoc &&
      typeof taxSettingsDoc.carryOverVatCreditEur === "number" &&
      Number.isFinite(taxSettingsDoc.carryOverVatCreditEur)
        ? Math.max(0, taxSettingsDoc.carryOverVatCreditEur)
        : 0;

    return computeQuarterPreviewData({
      fromMs: input.fromMs,
      toMs: input.toMs,
      centers,
      bbva,
      cash,
      clients,
      carryOverCreditEur,
    });
  });
}

export function updateAdminBbvaEntryTax(
  db: Db,
  input: AdminUpdateBbvaEntryTaxInput,
): ResultAsync<AdminBbvaEntry, ApiError> {
  const filter = buildMongoIdFilter(input.id);
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, "" | 1> = {};

  if (input.reconciled !== undefined) {
    $set.reconciled = input.reconciled;
  }
  if (input.supplierNote !== undefined) {
    if (input.supplierNote === null || input.supplierNote.trim() === "") {
      $unset.supplierNote = "";
    } else {
      $set.supplierNote = input.supplierNote.trim();
    }
  }

  if (input.resetToAuto) {
    $unset.manualType = "";
    $unset.manualVatProfile = "";
    $unset.customBaseEur = "";
    $unset.customVatEur = "";
    $unset.manualExpenseCategory = "";
    $unset.supplierName = "";
  } else {
    if (input.type !== undefined) {
      $set.type = input.type;
      $set.manualType = true;
    }
    if (input.vatProfile !== undefined) {
      $set.vatProfile = input.vatProfile;
      $set.manualVatProfile = input.vatProfile;
    }
    if (input.expenseCategory !== undefined) {
      if (input.expenseCategory === null) $unset.manualExpenseCategory = "";
      else $set.manualExpenseCategory = input.expenseCategory;
    }
    if (input.supplierName !== undefined) {
      if (input.supplierName === null || input.supplierName.trim() === "") {
        $unset.supplierName = "";
      } else {
        $set.supplierName = input.supplierName.trim();
      }
    }
    if (input.customBaseEur !== undefined) {
      if (input.customBaseEur === null) $unset.customBaseEur = "";
      else $set.customBaseEur = roundCurrency(input.customBaseEur);
    }
    if (input.customVatEur !== undefined) {
      if (input.customVatEur === null) $unset.customVatEur = "";
      else $set.customVatEur = roundCurrency(input.customVatEur);
    }
  }

  const updateDoc: Record<string, unknown> = {};
  if (Object.keys($set).length > 0) updateDoc.$set = $set;
  if (Object.keys($unset).length > 0) updateDoc.$unset = $unset;

  return fromMongoPromise(
    (async () => {
      if (Object.keys(updateDoc).length > 0) {
        await db.collection("bbva").updateOne(filter, updateDoc);
      }
      const [updatedDoc, userRules] = await Promise.all([
        db.collection<Record<string, unknown>>("bbva").findOne(filter),
        fetchUserVatRules(db),
      ]);
      return { updatedDoc, userRules };
    })(),
    "Failed to update BBVA entry tax classification",
  ).andThen(({ updatedDoc, userRules }) => {
    if (!updatedDoc) {
      return errAsync<AdminBbvaEntry, ApiError>(
        apiError({ code: "NOT_FOUND", service: "adminFinance", message: "BBVA entry not found" }),
      );
    }
    const normalized = normalizeBbvaDoc(updatedDoc, userRules);
    if (!normalized) {
      return errAsync<AdminBbvaEntry, ApiError>(
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          service: "adminFinance",
          message: "Updated BBVA entry is invalid",
        }),
      );
    }
    return okAsync(normalized);
  });
}

export function listAdminVatRules(db: Db): ResultAsync<AdminVatRulesListResponse, ApiError> {
  return fromMongoPromise(fetchUserVatRules(db), "Failed to list VAT rules").map((userRules) => {
    const combined = [...userRules, ...BUILTIN_VAT_RULES].sort((a, b) => a.priority - b.priority);
    return adminVatRulesListResponseSchema.parse({ rules: combined });
  });
}

export function upsertAdminVatRule(
  db: Db,
  input: AdminUpsertVatRuleInput,
): ResultAsync<AdminVatRule, ApiError> {
  if (input.id?.startsWith("builtin-")) {
    return errAsync<AdminVatRule, ApiError>(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message:
          "Built-in rules cannot be edited directly. Create a custom rule with higher priority.",
      }),
    );
  }

  const now = Date.now();
  const payload = {
    pattern: input.pattern.trim(),
    vatProfile: input.vatProfile,
    expenseCategory: input.expenseCategory ?? null,
    label: input.label?.trim() ?? "",
    priority: input.priority ?? 50,
    updatedAt: now,
  };

  return fromMongoPromise(
    (async () => {
      if (input.id) {
        const filter = buildMongoIdFilter(input.id);
        await db.collection("vat_rules").updateOne(filter, { $set: payload });
        const doc = await db.collection<Record<string, unknown>>("vat_rules").findOne(filter);
        return doc;
      }
      const _id = new ObjectId();
      const doc = { _id, ...payload, createdAt: now };
      await db.collection("vat_rules").insertOne(doc);
      return doc as Record<string, unknown>;
    })(),
    "Failed to save VAT rule",
  ).andThen((doc) => {
    const parsed = doc ? normalizeVatRuleDoc(doc) : null;
    if (!parsed) {
      return errAsync<AdminVatRule, ApiError>(
        apiError({ code: "NOT_FOUND", service: "adminFinance", message: "VAT rule not found" }),
      );
    }
    return okAsync(parsed);
  });
}

export function deleteAdminVatRule(
  db: Db,
  input: AdminDeleteVatRuleInput,
): ResultAsync<{ deleted: boolean }, ApiError> {
  if (input.id.startsWith("builtin-")) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Built-in rules cannot be deleted.",
      }),
    );
  }
  return fromMongoPromise(
    db.collection("vat_rules").deleteOne(buildMongoIdFilter(input.id)),
    "Failed to delete VAT rule",
  ).map((res) => ({ deleted: res.deletedCount > 0 }));
}

export function updateAdminQuarterTaxSettings(
  db: Db,
  input: AdminUpdateQuarterTaxSettingsInput,
): ResultAsync<AdminQuarterTaxSettings, ApiError> {
  const payload = {
    quarterKey: input.quarterKey,
    carryOverVatCreditEur: roundCurrency(Math.max(0, input.carryOverVatCreditEur)),
    notes: input.notes?.trim() ?? "",
    updatedAt: Date.now(),
  };

  return fromMongoPromise(
    db
      .collection("quarter_tax_settings")
      .updateOne({ quarterKey: input.quarterKey }, { $set: payload }, { upsert: true }),
    "Failed to update quarter tax settings",
  ).map(() =>
    adminQuarterTaxSettingsSchema.parse({
      quarterKey: payload.quarterKey,
      carryOverVatCreditEur: payload.carryOverVatCreditEur,
      notes: payload.notes,
    }),
  );
}

/**
 * Batch-generates sequential `billNumber`s for the provided `cash` entry IDs, grouping
 * same-client same-day entries (`Europe/Madrid`) under a single `billNumber` and resolving
 * missing `billInfo` from `users`.
 */
export function generateAdminQuarterBills(
  db: Db,
  input: AdminGenerateBillsInput,
): ResultAsync<AdminGenerateBillsResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const uniqueIds = Array.from(new Set(input.ids.map((id) => id.trim()).filter(Boolean)));
      const objectIds = uniqueIds
        .filter((id) => ObjectId.isValid(id))
        .map((id) => new ObjectId(id));

      const rawTargetDocs = await db
        .collection<Record<string, unknown>>("cash")
        .find({
          $or: [
            ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
            { _id: { $in: uniqueIds as unknown as ObjectId[] } },
          ],
        })
        .toArray();

      const cashItems: FinanceCashRow[] = [];
      for (const doc of rawTargetDocs) {
        const parsed = normalizeCashRow(doc);
        if (parsed) cashItems.push(parsed);
      }
      cashItems.sort((a, b) => a.date - b.date);

      // Cache per-center billRef & existing billNumbers for fast batch numbering
      const centerDocs = await db
        .collection<Record<string, unknown>>("centers")
        .find({}, { projection: { id: 1, billRef: 1 } })
        .toArray();
      const billRefByCenter = new Map<string, string>();
      for (const c of centerDocs) {
        if (typeof c.id === "string") {
          const ref =
            typeof c.billRef === "string" && c.billRef.trim() ? c.billRef.trim() : DEFAULT_BILL_REF;
          billRefByCenter.set(c.id, ref);
        }
      }

      const existingNumbersByRef = new Map<string, string[]>();
      const allocateNextBillNumber = async (centerId: LegacyCenterId): Promise<string> => {
        const billRef = billRefByCenter.get(centerId) ?? DEFAULT_BILL_REF;
        let existing = existingNumbersByRef.get(billRef);
        if (!existing) {
          const prefixRegex = new RegExp(`^${escapeRegex(billRef)}\\d+$`);
          const [cashNums, orderNums] = await Promise.all([
            db
              .collection("cash")
              .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
              .toArray(),
            db
              .collection("orders")
              .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
              .toArray(),
          ]);
          existing = [];
          for (const doc of cashNums) {
            const num = normalizeBillNumber((doc as Record<string, unknown>).billNumber);
            if (num) existing.push(num);
          }
          for (const doc of orderNums) {
            const num = normalizeBillNumber((doc as Record<string, unknown>).billNumber);
            if (num) existing.push(num);
          }
          existingNumbersByRef.set(billRef, existing);
        }

        const nextNumber = computeNextSequentialBillNumber(billRef, existing);
        existing.push(nextNumber);
        return nextNumber;
      };

      const processedCashIds = new Set<string>();
      const generatedBillNumbers = new Set<string>();
      let updatedEntries = 0;

      for (const cashItem of cashItems) {
        if (processedCashIds.has(cashItem.id)) continue;

        let groupEntries: FinanceCashRow[] = [cashItem];
        if (cashItem.clientId) {
          const { dateStr } = getMadridDateParts(cashItem.date);
          const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
          const sameDayDocs = await db
            .collection<Record<string, unknown>>("cash")
            .find({
              ...buildClientIdMatch(cashItem.clientId),
              date: { $gte: dayStartMs, $lte: dayEndMs },
              description: { $ne: BANK_DEPOSIT_DESCRIPTION },
            })
            .toArray();

          const parsedSameDay: FinanceCashRow[] = [];
          for (const doc of sameDayDocs) {
            const parsed = normalizeCashRow(doc);
            if (parsed) parsedSameDay.push(parsed);
          }
          if (parsedSameDay.length > 0) {
            groupEntries = parsedSameDay;
          }
        }

        let clientName = "Sin contacto";
        if (cashItem.clientId) {
          const clientDoc = await db
            .collection<Record<string, unknown>>("users")
            .findOne(buildMongoIdFilter(cashItem.clientId), {
              projection: { name: 1, surname: 1 },
            });
          if (clientDoc) {
            const full = `${typeof clientDoc.name === "string" ? clientDoc.name : ""} ${
              typeof clientDoc.surname === "string" ? clientDoc.surname : ""
            }`.trim();
            if (full) clientName = full;
          }
        }

        const existingBillInfo =
          groupEntries.find((entry) => entry.billInfo)?.billInfo ?? cashItem.billInfo;
        const billInfo = {
          name: clientName,
          ...existingBillInfo,
        };

        let billNumber = groupEntries.find((entry) => entry.billNumber)?.billNumber ?? null;
        if (!billNumber) {
          billNumber = await allocateNextBillNumber(groupEntries[0]!.user);
          generatedBillNumbers.add(billNumber);
        }

        for (const entry of groupEntries) {
          processedCashIds.add(entry.id);
          await db
            .collection("cash")
            .updateOne(buildMongoIdFilter(entry.id), { $set: { billNumber, billInfo } });
          updatedEntries += 1;
        }
      }

      return adminGenerateBillsResponseSchema.parse({
        updatedEntries,
        generatedBills: generatedBillNumbers.size,
      });
    })(),
    "Failed to generate quarterly bills",
  );
}

export interface QuarterBillPdfGroup {
  billNumber: string;
  dateStr: string;
  timestampMs: number;
  centerId: LegacyCenterId;
  billInfo: {
    name: string;
    nif: string;
    address: string;
    city: string;
    cap: string;
  };
  items: Array<{
    description: string;
    amountEur: number;
    paymentType: "tarjeta" | "efectivo" | "stripe" | "sabadell";
  }>;
}

export interface QuarterBillPdfSummaryCenter {
  centerId: LegacyCenterId;
  label: string;
  fromMs: number;
  toMs: number;
  cardEur: number;
  cashEur: number;
  onlineEur: number;
  totalEur: number;
}

export function loadQuarterBillsForPdf(
  db: Db,
  billNumbers: readonly string[],
): ResultAsync<
  { bills: QuarterBillPdfGroup[]; summary: QuarterBillPdfSummaryCenter[] },
  ApiError
> {
  return fromMongoPromise(
    (async () => {
      const cleaned = Array.from(new Set(billNumbers.map((n) => n.trim()).filter(Boolean)));
      const numericMatches = cleaned
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n));

      const [centerDocs, cashDocs] = await Promise.all([
        db.collection<Record<string, unknown>>("centers").find({}).toArray(),
        db
          .collection<Record<string, unknown>>("cash")
          .find({
            billNumber: {
              $in: [...cleaned, ...numericMatches],
            },
          })
          .sort({ date: 1 })
          .toArray(),
      ]);

      const centerLabelMap = new Map<LegacyCenterId, string>();
      for (const doc of centerDocs) {
        const c = normalizeCenterInfo(doc);
        if (c) centerLabelMap.set(c.id, c.label);
      }

      const byBillNumber = new Map<string, FinanceCashRow[]>();
      const allRows: FinanceCashRow[] = [];
      for (const doc of cashDocs) {
        const row = normalizeCashRow(doc);
        if (!row || !row.billNumber) continue;
        allRows.push(row);
        const list = byBillNumber.get(row.billNumber) ?? [];
        list.push(row);
        byBillNumber.set(row.billNumber, list);
      }

      const bills: QuarterBillPdfGroup[] = [];
      for (const billNumber of cleaned) {
        const rows = byBillNumber.get(billNumber);
        if (!rows || rows.length === 0) continue;
        rows.sort((a, b) => a.date - b.date);
        const first = rows[0]!;
        const info = rows.find((r) => r.billInfo)?.billInfo;

        bills.push({
          billNumber,
          dateStr: getMadridDateParts(first.date).dateStr,
          timestampMs: first.date,
          centerId: first.user,
          billInfo: {
            name: info?.name?.trim() || "Sin contacto",
            nif: info?.nif?.trim() || "",
            address: info?.address?.trim() || "",
            city: info?.city?.trim() || "",
            cap: info?.cap?.trim() || "",
          },
          items: rows.map((r) => ({
            description: r.description || "Servicio de belleza",
            amountEur: roundCurrency(r.amount),
            paymentType: r.type,
          })),
        });
      }

      bills.sort((a, b) => a.timestampMs - b.timestampMs);

      const summaryMap = new Map<LegacyCenterId, QuarterBillPdfSummaryCenter>();
      for (const row of allRows) {
        const existing = summaryMap.get(row.user) ?? {
          centerId: row.user,
          label: centerLabelMap.get(row.user) ?? row.user,
          fromMs: row.date,
          toMs: row.date,
          cardEur: 0,
          cashEur: 0,
          onlineEur: 0,
          totalEur: 0,
        };
        if (row.date < existing.fromMs) existing.fromMs = row.date;
        if (row.date > existing.toMs) existing.toMs = row.date;
        if (row.type === "tarjeta") existing.cardEur = roundCurrency(existing.cardEur + row.amount);
        else if (row.type === "efectivo")
          existing.cashEur = roundCurrency(existing.cashEur + row.amount);
        else existing.onlineEur = roundCurrency(existing.onlineEur + row.amount);
        existing.totalEur = roundCurrency(
          existing.cardEur + existing.cashEur + existing.onlineEur,
        );
        summaryMap.set(row.user, existing);
      }

      const summary = Array.from(summaryMap.values()).filter((s) => s.totalEur !== 0);
      return { bills, summary };
    })(),
    "Failed to load bills for quarterly PDF export",
  );
}

/**
 * Pure server-side port of legacy `BenefitsPreview` allocating online revenue and BBVA expenses
 * proportionally across physical active centers by physical revenue share (safely handling zero revenue).
 */
export function computeBenefitsPreviewData(params: {
  centers: readonly FinanceCenterInfo[];
  bbva: readonly AdminBbvaEntry[];
  cash: readonly FinanceCashRow[];
  onlyEmitted: boolean;
}): AdminBenefitsResponse {
  const { centers, bbva, cash, onlyEmitted } = params;

  const declared = cash
    .filter((item) => item.description !== BANK_DEPOSIT_DESCRIPTION)
    .filter((item) => (onlyEmitted ? Boolean(item.billNumber) : true));

  const negativeExpensesSum = bbva
    .filter((item) => item.type !== "generic-deposit" && item.amount < 0)
    .reduce((acc, item) => acc + item.amount, 0);

  const nonPhysicalCenters = centers.filter((c) => !c.physical && !c.closed);
  const totalOnlineRevenueEur = roundCurrency(
    nonPhysicalCenters.reduce(
      (acc, center) =>
        acc +
        declared
          .filter((item) => item.user === center.id)
          .reduce((sum, item) => sum + item.amount, 0),
      0,
    ),
  );

  const physicalCenters = centers.filter((c) => c.physical && !c.closed);
  const directByCenter = new Map<LegacyCenterId, number>();
  let totalPhysicalRevenue = 0;

  for (const center of physicalCenters) {
    const direct = roundCurrency(
      declared
        .filter((item) => item.user === center.id)
        .reduce((sum, item) => sum + item.amount, 0),
    );
    directByCenter.set(center.id, direct);
    totalPhysicalRevenue += direct;
  }

  const totalPhysicalRevenueEur = roundCurrency(totalPhysicalRevenue);

  const centerRows = physicalCenters.map((center) => {
    const directRevenueEur = directByCenter.get(center.id) ?? 0;
    const share = totalPhysicalRevenueEur > 0 ? directRevenueEur / totalPhysicalRevenueEur : 0;
    const allocatedOnlineEur = roundCurrency(share * totalOnlineRevenueEur);
    const allocatedExpensesEur = roundCurrency(share * negativeExpensesSum);
    const netProfitEur = roundCurrency(
      directRevenueEur + allocatedOnlineEur + allocatedExpensesEur,
    );

    return {
      centerId: center.id,
      label: center.label,
      directRevenueEur,
      sharePct: roundCurrency(share * 100),
      allocatedOnlineEur,
      allocatedExpensesEur,
      netProfitEur,
    };
  });

  const totalExpensesEur = roundCurrency(-negativeExpensesSum);
  const totalNetProfitEur = roundCurrency(
    totalPhysicalRevenueEur + totalOnlineRevenueEur + negativeExpensesSum,
  );

  return adminBenefitsResponseSchema.parse({
    centers: centerRows,
    totalPhysicalRevenueEur,
    totalOnlineRevenueEur,
    totalExpensesEur,
    totalNetProfitEur,
  });
}

export function getAdminBenefitsPreview(
  db: Db,
  input: AdminBenefitsInput,
): ResultAsync<AdminBenefitsResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection<Record<string, unknown>>("centers").find({}).toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .toArray(),
    ]),
    "Failed to compute benefits preview",
  ).map(([centerDocs, bbvaDocs, cashDocs]) => {
    const centers: FinanceCenterInfo[] = [];
    for (const doc of centerDocs) {
      const c = normalizeCenterInfo(doc);
      if (c) centers.push(c);
    }

    const bbva: AdminBbvaEntry[] = [];
    for (const doc of bbvaDocs) {
      const b = normalizeBbvaDoc(doc);
      if (b) bbva.push(b);
    }

    const cash: FinanceCashRow[] = [];
    for (const doc of cashDocs) {
      const row = normalizeCashRow(doc);
      if (row) cash.push(row);
    }

    return computeBenefitsPreviewData({
      centers,
      bbva,
      cash,
      onlyEmitted: input.onlyEmitted,
    });
  });
}

const SPANISH_MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

function buildComparisonPeriod(
  title: string,
  activeCenters: readonly FinanceCenterInfo[],
  currentByCenter: Map<LegacyCenterId, number>,
  previousByCenter: Map<LegacyCenterId, number>,
): AdminComparisonPeriod {
  let totalCurrent = 0;
  let totalPrevious = 0;

  const rows = activeCenters.map((center) => {
    const currentEur = roundCurrency(currentByCenter.get(center.id) ?? 0);
    const previousEur = roundCurrency(previousByCenter.get(center.id) ?? 0);
    const deltaEur = roundCurrency(currentEur - previousEur);
    const deltaPct =
      previousEur !== 0 ? roundCurrency((deltaEur / Math.abs(previousEur)) * 100) : null;

    totalCurrent += currentEur;
    totalPrevious += previousEur;

    return {
      centerId: center.id,
      label: center.label,
      currentEur,
      previousEur,
      deltaEur,
      deltaPct,
    };
  });

  const totalCurrentEur = roundCurrency(totalCurrent);
  const totalPreviousEur = roundCurrency(totalPrevious);
  const totalDeltaEur = roundCurrency(totalCurrentEur - totalPreviousEur);
  const totalDeltaPct =
    totalPreviousEur !== 0
      ? roundCurrency((totalDeltaEur / Math.abs(totalPreviousEur)) * 100)
      : null;

  return {
    title,
    rows,
    totalCurrentEur,
    totalPreviousEur,
    totalDeltaEur,
    totalDeltaPct,
  };
}

/**
 * Pure server-side port of legacy `TrimestralSummary` + `ComparingSummary` using `Europe/Madrid`
 * calendar months and returning both monthly breakdowns and the full-quarter YoY total.
 */
export function computeQuarterComparisonData(params: {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  centers: readonly FinanceCenterInfo[];
  cash: readonly FinanceCashRow[];
}): AdminQuarterComparisonResponse {
  const { year, quarter, centers, cash } = params;
  const previousYear = year - 1;
  const startMonth = (quarter - 1) * 3; // 0, 3, 6, 9
  const monthIndices = [startMonth, startMonth + 1, startMonth + 2] as const;

  const activeCenters = centers
    .filter((c) => !c.closed)
    .sort((a, b) => a.label.localeCompare(b.label, "es"));

  const validCash = cash.filter((item) => item.description !== BANK_DEPOSIT_DESCRIPTION);

  // Bucket by "YYYY-MM" -> centerId -> sum
  const buckets = new Map<string, Map<LegacyCenterId, number>>();
  for (const row of validCash) {
    const { dateStr } = getMadridDateParts(row.date);
    const ym = dateStr.slice(0, 7); // "YYYY-MM"
    let centerMap = buckets.get(ym);
    if (!centerMap) {
      centerMap = new Map();
      buckets.set(ym, centerMap);
    }
    centerMap.set(row.user, (centerMap.get(row.user) ?? 0) + row.amount);
  }

  const quarterCurrentByCenter = new Map<LegacyCenterId, number>();
  const quarterPreviousByCenter = new Map<LegacyCenterId, number>();

  const months = monthIndices.map((monthIdx) => {
    const mm = String(monthIdx + 1).padStart(2, "0");
    const currMap = buckets.get(`${year}-${mm}`) ?? new Map<LegacyCenterId, number>();
    const prevMap = buckets.get(`${previousYear}-${mm}`) ?? new Map<LegacyCenterId, number>();

    for (const center of activeCenters) {
      quarterCurrentByCenter.set(
        center.id,
        (quarterCurrentByCenter.get(center.id) ?? 0) + (currMap.get(center.id) ?? 0),
      );
      quarterPreviousByCenter.set(
        center.id,
        (quarterPreviousByCenter.get(center.id) ?? 0) + (prevMap.get(center.id) ?? 0),
      );
    }

    return buildComparisonPeriod(
      SPANISH_MONTH_NAMES[monthIdx] ?? mm,
      activeCenters,
      currMap,
      prevMap,
    );
  });

  const quarterTotal = buildComparisonPeriod(
    `Total ${quarter}T`,
    activeCenters,
    quarterCurrentByCenter,
    quarterPreviousByCenter,
  );

  return adminQuarterComparisonResponseSchema.parse({
    year,
    previousYear,
    quarter,
    months,
    quarterTotal,
  });
}

export function getAdminQuarterComparison(
  db: Db,
  input: AdminQuarterComparisonInput,
): ResultAsync<AdminQuarterComparisonResponse, ApiError> {
  const startMonth = (input.quarter - 1) * 3;
  // Pad by 1 day on each side so Europe/Madrid month boundaries are always included
  const padMs = ONE_DAY_MS;
  const currFrom = new Date(Date.UTC(input.year, startMonth, 1)).getTime() - padMs;
  const currTo = new Date(Date.UTC(input.year, startMonth + 3, 1)).getTime() + padMs;
  const prevFrom = new Date(Date.UTC(input.year - 1, startMonth, 1)).getTime() - padMs;
  const prevTo = new Date(Date.UTC(input.year - 1, startMonth + 3, 1)).getTime() + padMs;

  return fromMongoPromise(
    Promise.all([
      db.collection<Record<string, unknown>>("centers").find({}).toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({
          description: { $ne: BANK_DEPOSIT_DESCRIPTION },
          $or: [
            { date: { $gte: currFrom, $lte: currTo } },
            { date: { $gte: prevFrom, $lte: prevTo } },
          ],
        })
        .toArray(),
    ]),
    "Failed to compute quarterly comparison",
  ).map(([centerDocs, cashDocs]) => {
    const centers: FinanceCenterInfo[] = [];
    for (const doc of centerDocs) {
      const c = normalizeCenterInfo(doc);
      if (c) centers.push(c);
    }

    const cash: FinanceCashRow[] = [];
    for (const doc of cashDocs) {
      const row = normalizeCashRow(doc);
      if (row) cash.push(row);
    }

    return computeQuarterComparisonData({
      year: input.year,
      quarter: input.quarter,
      centers,
      cash,
    });
  });
}
