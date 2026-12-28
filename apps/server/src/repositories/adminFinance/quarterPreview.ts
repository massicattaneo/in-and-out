import {
  adminQuarterPreviewResponseSchema,
  eurToCents,
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
  type AdminQuarterPreviewInput,
  type AdminQuarterPreviewResponse,
  type AdminVatRule,
  type ApiError,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDateParts } from "../booking.js";
import { loadLinkedSupplierInvoicesMap } from "../emailInvoiceSync.js";
import { computeQuarterVatSummary, type LinkedSupplierInvoiceTax } from "../vatCalculator.js";
import {
  buildBbvaAmountsMap,
  collectLinkedInvoiceIdsFromDocs,
  fetchUserVatRules,
  fetchWorkerFullNames,
  normalizeBbvaDoc,
  normalizeUser,
} from "./bbvaNormalization.js";
import { selectCashEntriesToDeclare } from "./cashDeclarationSelector.js";
import {
  normalizeCashRow,
  normalizeCenterInfo,
  type FinanceCashRow,
  type FinanceCenterInfo,
  type FinanceClientRow,
} from "./cashNormalization.js";
import { BANK_DEPOSIT_DESCRIPTION, CARD_PAYMENT_TYPES, parseFiniteNumber } from "./mongoFilters.js";

function findRelatedUnemittedCash(
  validCash: readonly FinanceCashRow[],
  preemitted: readonly FinanceCashRow[],
  preemittedIds: ReadonlySet<string>,
): FinanceCashRow[] {
  const preemittedClientDayKeys = new Set<string>();
  for (const item of preemitted) {
    if (item.clientId) {
      preemittedClientDayKeys.add(`${item.clientId}|${getMadridDateParts(item.date).dateStr}`);
    }
  }

  const relatedToUpdate: FinanceCashRow[] = [];
  const seenRelatedIds = new Set<string>();
  for (const item of validCash) {
    if (preemittedIds.has(item.id) || seenRelatedIds.has(item.id) || !item.clientId) continue;
    const key = `${item.clientId}|${getMadridDateParts(item.date).dateStr}`;
    if (!preemittedClientDayKeys.has(key)) continue;
    seenRelatedIds.add(item.id);
    relatedToUpdate.push(item);
  }
  return relatedToUpdate;
}

function buildQuarterCentersBreakdown(params: {
  centers: readonly FinanceCenterInfo[];
  allBills: readonly FinanceCashRow[];
  clients: readonly FinanceClientRow[];
  fromMs: number;
  toMs: number;
}): AdminQuarterPreviewResponse["centersBreakdown"] {
  return params.centers
    .filter((c) => !c.closed)
    .map((center) => ({
      centerId: center.id,
      label: center.label,
      cardEur: sumCurrency(
        params.allBills
          .filter((item) => item.user === center.id && CARD_PAYMENT_TYPES.has(item.type))
          .map((item) => item.amount),
      ),
      cashEur: sumCurrency(
        params.allBills
          .filter((item) => item.user === center.id && item.type === "efectivo")
          .map((item) => item.amount),
      ),
      newClientsCount: params.clients.filter(
        (cli) =>
          cli.created >= params.fromMs && cli.created <= params.toMs && cli.user === center.id,
      ).length,
    }));
}

function summarizeQuarterBbvaExpenses(bbva: readonly AdminBbvaEntry[]): {
  socialSecurityEur: number;
  salariesEur: number;
  taxesEur: number;
} {
  const negativeBbva = bbva.filter((item) => item.amount < 0);
  return {
    socialSecurityEur: sumCurrency(
      negativeBbva
        .filter((item) => item.type === "social-security-payment")
        .map((item) => -item.amount),
    ),
    salariesEur: sumCurrency(
      negativeBbva.filter((item) => item.type === "salary-payment").map((item) => -item.amount),
    ),
    taxesEur: sumCurrency(
      negativeBbva.filter((item) => item.type === "tax-payment").map((item) => -item.amount),
    ),
  };
}

function collectSortedUniqueBillNumbers(allBills: readonly FinanceCashRow[]): string[] {
  const uniqueBillNumbers: string[] = [];
  const seenBillNumbers = new Set<string>();
  const sortedBills = [...allBills].sort((a, b) => a.date - b.date);
  for (const bill of sortedBills) {
    if (bill.billNumber && !seenBillNumbers.has(bill.billNumber)) {
      seenBillNumbers.add(bill.billNumber);
      uniqueBillNumbers.push(bill.billNumber);
    }
  }
  return uniqueBillNumbers;
}

function partitionQuarterBillRows(params: {
  fromMs: number;
  toMs: number;
  centers: readonly FinanceCenterInfo[];
  bbva: readonly AdminBbvaEntry[];
  cash: readonly FinanceCashRow[];
}) {
  const validCash = params.cash.filter((item) => item.description !== BANK_DEPOSIT_DESCRIPTION);
  const preemitted = validCash.filter((item) => Boolean(item.billNumber));
  const preemittedIds = new Set(preemitted.map((item) => item.id));
  const relatedToUpdate = findRelatedUnemittedCash(validCash, preemitted, preemittedIds);

  const bbvaCashAmountCents = params.bbva
    .filter((item) => item.type === "cash-deposit")
    .reduce((tot, item) => tot + eurToCents(item.amount), 0);
  const preemittedCashCents = preemitted
    .filter((item) => item.type === "efectivo")
    .reduce((tot, item) => tot + eurToCents(item.amount), 0);

  const toCash = validCash
    .filter((item) => !preemittedIds.has(item.id))
    .sort((first, second) => Number(Boolean(second.clientId)) - Number(Boolean(first.clientId)));

  const cashPreview = selectCashEntriesToDeclare({
    candidates: toCash,
    centers: params.centers,
    maxCashAmountCents: bbvaCashAmountCents - preemittedCashCents,
    fromMs: params.fromMs,
    toMs: params.toMs,
  });
  const cardPreview = toCash.filter((item) => CARD_PAYMENT_TYPES.has(item.type) && item.amount > 0);
  return {
    preemitted,
    relatedToUpdate,
    toEmitIds: [...cashPreview, ...cardPreview].map((item) => item.id),
    allBills: [...preemitted, ...cashPreview, ...cardPreview],
  };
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
  const { preemitted, relatedToUpdate, toEmitIds, allBills } = partitionQuarterBillRows({
    fromMs,
    toMs,
    centers,
    bbva,
    cash,
  });

  const totalCardEur = sumCurrency(
    allBills.filter((item) => CARD_PAYMENT_TYPES.has(item.type)).map((item) => item.amount),
  );
  const vatSummary = computeQuarterVatSummary({
    revenueRows: allBills,
    bbvaEntries: bbva,
    cashCardEur: totalCardEur,
    carryOverCreditEur,
  });

  return adminQuarterPreviewResponseSchema.parse({
    canPreview: relatedToUpdate.length === 0,
    preemittedCount: preemitted.length,
    relatedToUpdateIds: relatedToUpdate.map((item) => item.id),
    relatedToUpdateCount: relatedToUpdate.length,
    toEmitCount: toEmitIds.length,
    toEmitIds,
    allBillsCount: allBills.length,
    allBillNumbers: collectSortedUniqueBillNumbers(allBills),
    centersBreakdown: buildQuarterCentersBreakdown({ centers, allBills, clients, fromMs, toMs }),
    totals: {
      cardEur: totalCardEur,
      cashEur: sumCurrency(
        allBills.filter((item) => item.type === "efectivo").map((item) => item.amount),
      ),
      inputsEur: sumCurrency(allBills.map((item) => item.amount)),
      newClientsCount: clients.filter((cli) => cli.created >= fromMs && cli.created <= toMs).length,
    },
    expensesByType: {
      ...summarizeQuarterBbvaExpenses(bbva),
      deductibleOutputsEur: vatSummary.soportado.totalGrossEur,
    },
    vatSubjectEur: roundCurrency(
      vatSummary.repercutido.baseEur - vatSummary.soportado.totalBaseEur,
    ),
    vatPayableEur: vatSummary.netVatPayableEur,
    vatSummary,
  });
}

interface RawQuarterPreviewCollections {
  centerDocs: Record<string, unknown>[];
  bbvaDocs: Record<string, unknown>[];
  cashDocs: Record<string, unknown>[];
  clientDocs: Record<string, unknown>[];
  userRules: AdminVatRule[];
  workerFullNames: string[];
  taxSettingsDoc: Record<string, unknown> | null;
  linkedInvoicesById: Map<string, LinkedSupplierInvoiceTax>;
}

async function fetchQuarterPreviewCollections(
  db: Db,
  input: AdminQuarterPreviewInput,
): Promise<RawQuarterPreviewCollections> {
  const [centerDocs, bbvaDocs, cashDocs, clientDocs, userRules, workerFullNames, taxSettingsDoc] =
    await Promise.all([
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
      fetchWorkerFullNames(db),
      input.quarterKey
        ? db
            .collection<Record<string, unknown>>("quarter_tax_settings")
            .findOne({ quarterKey: input.quarterKey })
        : Promise.resolve(null),
    ]);
  const linkedIds = collectLinkedInvoiceIdsFromDocs(bbvaDocs);
  const linkedInvoicesById = await loadLinkedSupplierInvoicesMap(db, linkedIds);
  return {
    centerDocs,
    bbvaDocs,
    cashDocs,
    clientDocs,
    userRules,
    workerFullNames,
    taxSettingsDoc,
    linkedInvoicesById,
  };
}

function normalizeClientRows(clientDocs: readonly Record<string, unknown>[]): FinanceClientRow[] {
  const clients: FinanceClientRow[] = [];
  for (const doc of clientDocs) {
    const created = parseFiniteNumber(doc.created);
    if (created === null) continue;
    clients.push({ created, user: normalizeUser(doc.user) });
  }
  return clients;
}

function normalizeQuarterCollections(raw: RawQuarterPreviewCollections): {
  centers: FinanceCenterInfo[];
  bbva: AdminBbvaEntry[];
  cash: FinanceCashRow[];
  clients: FinanceClientRow[];
  carryOverCreditEur: number;
} {
  const centers = raw.centerDocs
    .map(normalizeCenterInfo)
    .filter((item): item is FinanceCenterInfo => item !== null);
  const bbvaAmountsById = buildBbvaAmountsMap(raw.bbvaDocs);
  const bbva = raw.bbvaDocs
    .map((doc) =>
      normalizeBbvaDoc(doc, {
        userRules: raw.userRules,
        linkedInvoicesById: raw.linkedInvoicesById,
        bbvaAmountsById,
        workerFullNames: raw.workerFullNames,
      }),
    )
    .filter((item): item is AdminBbvaEntry => item !== null);
  const cash = raw.cashDocs
    .map(normalizeCashRow)
    .filter((item): item is FinanceCashRow => item !== null);
  const carryOverValue = parseFiniteNumber(raw.taxSettingsDoc?.carryOverVatCreditEur);

  return {
    centers,
    bbva,
    cash,
    clients: normalizeClientRows(raw.clientDocs),
    carryOverCreditEur: carryOverValue !== null ? Math.max(0, carryOverValue) : 0,
  };
}

export function getAdminQuarterPreview(
  db: Db,
  input: AdminQuarterPreviewInput,
): ResultAsync<AdminQuarterPreviewResponse, ApiError> {
  return fromMongoPromise(
    fetchQuarterPreviewCollections(db, input),
    "Failed to compute quarter billing preview",
  ).map((raw) =>
    computeQuarterPreviewData({
      fromMs: input.fromMs,
      toMs: input.toMs,
      ...normalizeQuarterCollections(raw),
    }),
  );
}
