import type { AdminBbvaEntry, ApiError } from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import type { FinanceCashRow, FinanceCenterInfo } from "../adminFinance.js";
import { fetchWorkerFullNames } from "../adminFinance/bbvaNormalization.js";
import { loadLinkedSupplierInvoicesMap } from "../emailInvoiceSync.js";
import type { LinkedSupplierInvoiceTax } from "../vatCalculator.js";
import {
  collectBbvaLinkedInvoiceIndex,
  normalizeBbvaDocument,
  normalizeCarryOverByQuarter,
  normalizeCashDocument,
  normalizeCenterDocument,
  normalizeClientDocuments,
  normalizeVatRules,
} from "./documentNormalization.js";
import { getMadridYearRangeMs, ONE_DAY_MS } from "./madridPeriodBounds.js";
import { buildAnnualFinancialReportData } from "./reportAggregation.js";
import type { AnnualFinancialReportData } from "./reportTypes.js";

interface RawAnnualReportDocuments {
  centerDocs: Record<string, unknown>[];
  bbvaDocs: Record<string, unknown>[];
  cashYearDocs: Record<string, unknown>[];
  cashPrevDocs: Record<string, unknown>[];
  clientDocs: Record<string, unknown>[];
  ruleDocs: Record<string, unknown>[];
  settingsDocs: Record<string, unknown>[];
  workerFullNames: string[];
  linkedInvoicesById: Map<string, LinkedSupplierInvoiceTax>;
  bbvaAmountsById: Map<string, number>;
}

async function fetchAnnualReportDocuments(db: Db, year: number): Promise<RawAnnualReportDocuments> {
  const { startMs: yearStartMs, endMs: yearEndMs } = getMadridYearRangeMs(year);
  const { startMs: prevYearStartMs, endMs: prevYearEndMs } = getMadridYearRangeMs(year - 1);
  const prevStartMs = prevYearStartMs - ONE_DAY_MS;
  const prevEndMs = prevYearEndMs + ONE_DAY_MS;
  const quarterKeys = [`${year}-Q1`, `${year}-Q2`, `${year}-Q3`, `${year}-Q4`];

  const [
    centerDocs,
    bbvaDocs,
    cashYearDocs,
    cashPrevDocs,
    clientDocs,
    ruleDocs,
    settingsDocs,
    workerFullNames,
  ] = await Promise.all([
    db.collection<Record<string, unknown>>("centers").find({}).toArray(),
    db
      .collection<Record<string, unknown>>("bbva")
      .find({ date: { $gte: yearStartMs, $lte: yearEndMs } })
      .sort({ date: 1 })
      .toArray(),
    db
      .collection<Record<string, unknown>>("cash")
      .find({ date: { $gte: yearStartMs - ONE_DAY_MS, $lte: yearEndMs + ONE_DAY_MS } })
      .sort({ date: 1 })
      .toArray(),
    db
      .collection<Record<string, unknown>>("cash")
      .find({ date: { $gte: prevStartMs, $lte: prevEndMs } })
      .toArray(),
    db
      .collection<Record<string, unknown>>("users")
      .find(
        { created: { $gte: yearStartMs, $lte: yearEndMs } },
        { projection: { created: 1, user: 1 } },
      )
      .toArray(),
    db.collection<Record<string, unknown>>("vat_rules").find({}).sort({ priority: 1 }).toArray(),
    db
      .collection<Record<string, unknown>>("quarter_tax_settings")
      .find({ quarterKey: { $in: quarterKeys } })
      .toArray(),
    fetchWorkerFullNames(db),
  ]);

  const { linkedInvoiceIds, bbvaAmountsById } = collectBbvaLinkedInvoiceIndex(bbvaDocs);
  const linkedInvoicesById = await loadLinkedSupplierInvoicesMap(db, linkedInvoiceIds);

  return {
    centerDocs,
    bbvaDocs,
    cashYearDocs,
    cashPrevDocs,
    clientDocs,
    ruleDocs,
    settingsDocs,
    workerFullNames,
    linkedInvoicesById,
    bbvaAmountsById,
  };
}

function assembleAnnualReportFromDocuments(
  year: number,
  nowMs: number | undefined,
  raw: RawAnnualReportDocuments,
): AnnualFinancialReportData {
  const userRules = normalizeVatRules(raw.ruleDocs);
  const centers = raw.centerDocs
    .map(normalizeCenterDocument)
    .filter((center): center is FinanceCenterInfo => center !== null);
  const bbvaYear = raw.bbvaDocs
    .map((doc) =>
      normalizeBbvaDocument(doc, {
        userRules,
        linkedInvoicesById: raw.linkedInvoicesById,
        bbvaAmountsById: raw.bbvaAmountsById,
        workerFullNames: raw.workerFullNames,
      }),
    )
    .filter((entry): entry is AdminBbvaEntry => entry !== null);
  const cashYear = raw.cashYearDocs
    .map(normalizeCashDocument)
    .filter((row): row is FinanceCashRow => row !== null);
  const cashPrevYear = raw.cashPrevDocs
    .map(normalizeCashDocument)
    .filter((row): row is FinanceCashRow => row !== null);
  const clientsYear = normalizeClientDocuments(raw.clientDocs);
  const carryOverByQuarter = normalizeCarryOverByQuarter(raw.settingsDocs);

  return buildAnnualFinancialReportData({
    year,
    nowMs,
    centers,
    bbvaYear,
    cashYear,
    cashPrevYear,
    clientsYear,
    carryOverByQuarter,
  });
}

export function loadAnnualFinancialReportData(
  db: Db,
  year: number,
  nowMs?: number,
): ResultAsync<AnnualFinancialReportData, ApiError> {
  return fromMongoPromise(
    fetchAnnualReportDocuments(db, year),
    "Failed to load annual financial report data",
  ).map((raw) => assembleAnnualReportFromDocuments(year, nowMs, raw));
}
