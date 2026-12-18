import {
  adminReconcileMutationResponseSchema,
  adminReconciliationOverviewResponseSchema,
  apiError,
  type AdminBbvaEntry,
  type AdminFinancePeriodInput,
  type AdminReconcileGroupInput,
  type AdminReconcileMutationResponse,
  type AdminReconciliationOverviewResponse,
  type AdminUnlinkReconciliationPairInput,
  type ApiError,
  type ReconciliationSuggestion,
  type SupplierInvoice,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import { listAdminBbvaEntries } from "./adminFinance.js";
import { listSupplierInvoices, SUPPLIER_INVOICES_COLLECTION } from "./emailInvoiceSync.js";
import { normalizeLinkedIdArray, roundCurrency } from "./vatCalculator.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const AMOUNT_TOLERANCE_EXACT = 0.02;
const AMOUNT_TOLERANCE_CLOSE = 0.05;
const AMOUNT_TOLERANCE_GROUP = 0.15;
const MAX_GROUP_SIZE = 4;

const GENERIC_SUPPLIER_STOPWORDS = new Set([
  "slu",
  "sl",
  "sa",
  "sau",
  "sll",
  "sc",
  "scp",
  "ltd",
  "gmbh",
  "inc",
  "sas",
  "spain",
  "espana",
  "espanola",
  "iberia",
  "iberica",
  "europe",
  "europa",
  "malaga",
  "madrid",
  "barcelona",
  "sevilla",
  "valencia",
  "andalucia",
  "facturas",
  "factura",
  "facturacion",
  "contabilidad",
  "administracion",
  "billing",
  "noreply",
  "info",
  "gmail",
  "hotmail",
  "outlook",
  "yahoo",
  "icloud",
  "live",
  "pago",
  "pagos",
  "tarjeta",
  "transferencia",
  "transferencias",
  "adeudo",
  "domiciliacion",
  "recibo",
  "cuota",
  "compra",
  "compras",
  "comercio",
  "comercial",
  "servicios",
  "servicio",
  "productos",
  "producto",
  "gestion",
  "grupo",
  "centro",
  "centros",
  "belleza",
  "estetica",
  "estetico",
  "esteticos",
  "clinica",
  "salon",
  "cosmetica",
  "cosmeticos",
  "distribucion",
  "distribuciones",
  "suministros",
  "profesional",
  "profesionales",
  "sociedad",
  "limitada",
  "anonima",
  "online",
  "digital",
  "internacional",
  "international",
  "trading",
  "solutions",
  "system",
  "systems",
  "store",
  "shop",
  "tiendas",
  "tienda",
  "local",
  "corriente",
  "mensual",
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
  "hidime",
  "inandout",
  "inandoutbelleza",
  "bbva",
]);

function toObjectIdIfValid(id: string): ObjectId | string {
  return ObjectId.isValid(id) ? new ObjectId(id) : id;
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractEmailDomainToken(email: string): string | null {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  if (!domain) return null;
  const parts = domain.split(".").filter(Boolean);
  const base = parts[0] ?? "";
  if (base.length < 4 || GENERIC_SUPPLIER_STOPWORDS.has(base)) return null;
  return base;
}

function extractSupplierTokens(raw: string, email = ""): string[] {
  const tokens = normalizeSearchText(raw)
    .split(" ")
    .filter((token) => token.length >= 4 && !GENERIC_SUPPLIER_STOPWORDS.has(token) && !/^\d+$/.test(token));
  const domainToken = extractEmailDomainToken(email);
  if (domainToken && !tokens.includes(domainToken)) {
    tokens.push(domainToken);
  }
  return tokens;
}

function hasSupplierOverlap(bbvaText: string, invoiceText: string, invoiceEmail = ""): boolean {
  const tokens = extractSupplierTokens(invoiceText, invoiceEmail);
  if (tokens.length === 0) return false;
  const normBbva = normalizeSearchText(bbvaText);
  return tokens.some((token) => normBbva.includes(token));
}

function hasInvoiceNumberInBbva(bbvaDescription: string, invoiceNumber: string | null): boolean {
  if (!invoiceNumber) return false;
  const cleanNum = invoiceNumber.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (cleanNum.length < 4 || !/\d/.test(cleanNum)) return false;
  // Avoid matching bare 4-digit years like "2026"
  if (/^20\d{2}$/.test(cleanNum)) return false;
  const cleanBbva = bbvaDescription.toLowerCase().replace(/[^a-z0-9]/g, "");
  return cleanBbva.includes(cleanNum);
}

function findSubsetsMatchingTarget<T>(
  items: readonly T[],
  getAmount: (item: T) => number,
  targetEur: number,
  maxSize: number,
  tolerance: number,
  maxResults = 3,
): T[][] {
  const results: T[][] = [];
  // Sort ascending by amount for clean pruning
  const sorted = [...items]
    .filter((item) => {
      const amt = getAmount(item);
      return amt > 0.01 && amt < targetEur - 0.01;
    })
    .sort((a, b) => getAmount(a) - getAmount(b));

  // Limit search pool to avoid combinatorial explosion on large quarters
  const pool = sorted.slice(0, 28);
  const current: T[] = [];

  const backtrack = (startIdx: number, runningSum: number) => {
    if (results.length >= maxResults) return;
    if (current.length >= 2) {
      if (Math.abs(runningSum - targetEur) <= tolerance) {
        results.push([...current]);
        return;
      }
    }
    if (current.length >= maxSize) return;

    for (let i = startIdx; i < pool.length; i += 1) {
      const item = pool[i]!;
      const nextSum = roundCurrency(runningSum + getAmount(item));
      if (nextSum > targetEur + tolerance) {
        break; // Sorted ascending, so no later item can fit
      }
      current.push(item);
      backtrack(i + 1, nextSum);
      current.pop();
      if (results.length >= maxResults) return;
    }
  };

  backtrack(0, 0);
  return results;
}

/**
 * High-precision matching engine detecting 1:1, 1:N (1 BBVA -> multiple invoices), and N:1
 * (multiple BBVA -> 1 invoice) reconciliation suggestions while avoiding random amount coincidences.
 */
export function computeReconciliationSuggestions(
  bbvaEntries: readonly AdminBbvaEntry[],
  invoices: readonly SupplierInvoice[],
): ReconciliationSuggestion[] {
  interface RankedSuggestion extends ReconciliationSuggestion {
    avgDateDiffDays: number;
  }

  const rawSuggestions: RankedSuggestion[] = [];
  const seenKeys = new Set<string>();

  const pushSuggestion = (s: RankedSuggestion) => {
    const key = `${s.kind}|${[...s.bbvaIds].sort().join(",")}|${[...s.invoiceIds].sort().join(",")}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    rawSuggestions.push(s);
  };

  // Candidate pools: operational unmatched/partial BBVA outflows & unlinked non-discarded invoices with positive total
  const openBbva = bbvaEntries.filter(
    (b) =>
      b.amount < 0 &&
      (b.invoiceMatchStatus === "unmatched" || b.invoiceMatchStatus === "partial"),
  );
  const openInvoices = invoices.filter(
    (inv) =>
      inv.status !== "discarded" &&
      inv.linkedBbvaIds.length === 0 &&
      typeof inv.totalEur === "number" &&
      inv.totalEur > 0,
  );

  // Count how many open invoices share the same rounded amount (to avoid ambiguous round-number coincidences)
  const invoiceAmountFreq = new Map<number, number>();
  for (const inv of openInvoices) {
    const amt = roundCurrency(inv.totalEur!);
    invoiceAmountFreq.set(amt, (invoiceAmountFreq.get(amt) ?? 0) + 1);
  }

  // 1. Direct 1:1 matches (unmatched BBVA <-> unlinked invoice)
  for (const bbva of openBbva) {
    if (bbva.linkedInvoiceIds.length > 0) continue;
    const target = roundCurrency(Math.abs(bbva.amount));
    const bbvaLabel = `${bbva.supplierName} ${bbva.description}`;

    for (const inv of openInvoices) {
      const invTotal = roundCurrency(inv.totalEur!);
      const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
      const diffDays = Math.abs(bbva.date - invDate) / DAY_MS;
      if (diffDays > 30) continue;

      const diffEur = roundCurrency(Math.abs(target - invTotal));
      if (diffEur > 1.0) continue;

      const invLabel = `${inv.supplierName ?? ""} ${inv.fromName}`;
      const supplierMatch = hasSupplierOverlap(bbvaLabel, invLabel, inv.fromEmail);
      const invoiceNumMatch = hasInvoiceNumberInBbva(bbva.description, inv.invoiceNumber);

      let score = 0;
      const reasons: string[] = [];

      if (invoiceNumMatch) {
        score += 45;
        reasons.push(`Nº ${inv.invoiceNumber}`);
      }

      if (supplierMatch) {
        score += 35;
        reasons.push("Proveedor coincide");
      }

      if (diffEur <= AMOUNT_TOLERANCE_EXACT) {
        score += 55;
        reasons.push("Importe exacto");
      } else if (diffEur <= AMOUNT_TOLERANCE_CLOSE) {
        score += 45;
        reasons.push("Importe exacto");
      } else if (supplierMatch || invoiceNumMatch) {
        // Only allow fuzzy amount diff (0.06..1.00 €) when supplier or invoice number matches
        score += 25;
        reasons.push(`Dif. ${diffEur.toFixed(2)} €`);
      } else {
        continue;
      }

      // Without supplier or invoice-number match, only accept unique, exact-cent matches very close in date
      if (!supplierMatch && !invoiceNumMatch) {
        const isRoundMultipleOf10 = target % 10 === 0 && target <= 200;
        const isUniqueAmount = (invoiceAmountFreq.get(invTotal) ?? 0) === 1;
        if (diffEur > AMOUNT_TOLERANCE_EXACT) continue;
        if (diffDays > 7) continue;
        if (isRoundMultipleOf10 && diffDays > 3) continue;
        if (!isUniqueAmount) continue;
        // Require non-zero cents (e.g. 143.87 €) OR very close date (<= 3 days)
        const hasDistinctCents = Math.round((target % 1) * 100) !== 0;
        if (!hasDistinctCents && diffDays > 3) continue;
        score += 10;
      }

      if (diffDays <= 4) {
        score += 12;
        reasons.push("Fecha muy próxima");
      } else if (diffDays <= 12) {
        score += 6;
        reasons.push("Fecha próxima");
      }

      if (score >= 70) {
        pushSuggestion({
          kind: "1_to_1",
          bbvaIds: [bbva.id],
          invoiceIds: [inv.id],
          bbvaTotalEur: target,
          invoicesTotalEur: invTotal,
          diffEur,
          score,
          reason: reasons.join(" · "),
          avgDateDiffDays: diffDays,
        });
      }
    }
  }

  // 2. 1:N matches (1 BBVA payment -> 2..4 invoices of the SAME supplier whose sum matches remaining BBVA amount)
  for (const bbva of openBbva) {
    const remainingTarget = roundCurrency(
      Math.max(0, Math.abs(bbva.amount) - bbva.linkedInvoicesTotalEur),
    );
    if (remainingTarget < 1) continue;

    const bbvaLabel = `${bbva.supplierName} ${bbva.description}`;
    const supplierMatchedInvoices = openInvoices.filter((inv) => {
      const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
      if (Math.abs(bbva.date - invDate) > 30 * DAY_MS) return false;
      return hasSupplierOverlap(bbvaLabel, `${inv.supplierName ?? ""} ${inv.fromName}`, inv.fromEmail);
    });

    if (supplierMatchedInvoices.length < 2) continue;

    const candidateSubsets = findSubsetsMatchingTarget(
      supplierMatchedInvoices,
      (inv) => inv.totalEur!,
      remainingTarget,
      MAX_GROUP_SIZE,
      AMOUNT_TOLERANCE_GROUP,
      2,
    );

    for (const subset of candidateSubsets) {
      const sumInvoices = roundCurrency(subset.reduce((acc, inv) => acc + (inv.totalEur ?? 0), 0));
      const diffEur = roundCurrency(Math.abs(remainingTarget - sumInvoices));
      const avgDateDiffDays =
        subset.reduce((acc, inv) => acc + Math.abs(bbva.date - (inv.invoiceDateMs ?? inv.emailDateMs)) / DAY_MS, 0) /
        subset.length;

      const score = (diffEur <= AMOUNT_TOLERANCE_EXACT ? 92 : 82) + (avgDateDiffDays <= 10 ? 5 : 0);
      const reasons = [
        `1 pago BBVA = ${subset.length} facturas`,
        "Mismo proveedor",
        diffEur <= AMOUNT_TOLERANCE_EXACT ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
      ];

      pushSuggestion({
        kind: "1_to_n",
        bbvaIds: [bbva.id],
        invoiceIds: subset.map((i) => i.id),
        bbvaTotalEur: remainingTarget,
        invoicesTotalEur: sumInvoices,
        diffEur,
        score,
        reason: reasons.join(" · "),
        avgDateDiffDays,
      });
    }
  }

  // 3. N:1 matches (2..4 BBVA payments of the SAME supplier -> 1 invoice whose total equals sum of payments)
  const unlinkedBbva = openBbva.filter((b) => b.linkedInvoiceIds.length === 0);
  for (const inv of openInvoices) {
    const target = roundCurrency(inv.totalEur!);
    if (target < 1) continue;
    const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
    const invLabel = `${inv.supplierName ?? ""} ${inv.fromName}`;

    const supplierMatchedBbva = unlinkedBbva.filter((b) => {
      if (Math.abs(b.date - invDate) > 30 * DAY_MS) return false;
      return hasSupplierOverlap(`${b.supplierName} ${b.description}`, invLabel, inv.fromEmail);
    });

    if (supplierMatchedBbva.length < 2) continue;

    const candidateSubsets = findSubsetsMatchingTarget(
      supplierMatchedBbva,
      (b) => Math.abs(b.amount),
      target,
      MAX_GROUP_SIZE,
      AMOUNT_TOLERANCE_GROUP,
      2,
    );

    for (const subset of candidateSubsets) {
      const sumBbva = roundCurrency(subset.reduce((acc, b) => acc + Math.abs(b.amount), 0));
      const diffEur = roundCurrency(Math.abs(target - sumBbva));
      const avgDateDiffDays =
        subset.reduce((acc, b) => acc + Math.abs(b.date - invDate) / DAY_MS, 0) / subset.length;

      const score = (diffEur <= AMOUNT_TOLERANCE_EXACT ? 90 : 80) + (avgDateDiffDays <= 10 ? 5 : 0);
      const reasons = [
        `${subset.length} pagos BBVA = 1 factura`,
        "Mismo proveedor",
        diffEur <= AMOUNT_TOLERANCE_EXACT ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
      ];

      pushSuggestion({
        kind: "n_to_1",
        bbvaIds: subset.map((b) => b.id),
        invoiceIds: [inv.id],
        bbvaTotalEur: sumBbva,
        invoicesTotalEur: target,
        diffEur,
        score,
        reason: reasons.join(" · "),
        avgDateDiffDays,
      });
    }
  }

  // Rank by confidence score, then smallest diff, then closest date; greedily avoid duplicate/conflicting IDs
  rawSuggestions.sort(
    (a, b) => b.score - a.score || a.diffEur - b.diffEur || a.avgDateDiffDays - b.avgDateDiffDays,
  );

  const usedBbva = new Set<string>();
  const usedInvoices = new Set<string>();
  const finalSuggestions: ReconciliationSuggestion[] = [];

  for (const s of rawSuggestions) {
    if (s.bbvaIds.some((id) => usedBbva.has(id))) continue;
    if (s.invoiceIds.some((id) => usedInvoices.has(id))) continue;
    for (const id of s.bbvaIds) usedBbva.add(id);
    for (const id of s.invoiceIds) usedInvoices.add(id);
    finalSuggestions.push({
      kind: s.kind,
      bbvaIds: s.bbvaIds,
      invoiceIds: s.invoiceIds,
      bbvaTotalEur: s.bbvaTotalEur,
      invoicesTotalEur: s.invoicesTotalEur,
      diffEur: s.diffEur,
      score: s.score,
      reason: s.reason,
    });
    if (finalSuggestions.length >= 25) break;
  }

  return finalSuggestions;
}

/**
 * Loads the complete reconciliation overview for a period: BBVA outflows, nearby supplier invoices,
 * smart 1:1 / 1:N / N:1 suggestions, and coverage summary KPIs.
 */
export function getAdminReconciliationOverview(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminReconciliationOverviewResponse, ApiError> {
  return ResultAsync.combine([
    listAdminBbvaEntries(db, input),
    listSupplierInvoices(db, {
      fromMs: input.fromMs - 30 * DAY_MS,
      toMs: input.toMs + 30 * DAY_MS,
    }),
  ]).map(([bbvaRes, invoicesRes]) => {
    const bbvaOutflows = bbvaRes.items.filter((e) => e.amount < 0);
    const activeInvoices = invoicesRes.items.filter((i) => i.status !== "discarded");

    let matchedCount = 0;
    let partialCount = 0;
    let unmatchedCount = 0;
    let notRequiredCount = 0;
    let unmatchedTotalEur = 0;
    let partialMissingTotalEur = 0;

    for (const entry of bbvaOutflows) {
      const absAmt = Math.abs(entry.amount);
      switch (entry.invoiceMatchStatus) {
        case "matched":
          matchedCount += 1;
          break;
        case "partial":
          partialCount += 1;
          partialMissingTotalEur += Math.max(0, absAmt - entry.linkedInvoicesTotalEur);
          break;
        case "unmatched":
          unmatchedCount += 1;
          unmatchedTotalEur += absAmt;
          break;
        case "not_required":
          notRequiredCount += 1;
          break;
      }
    }

    const totalOperationalExpenses = matchedCount + partialCount + unmatchedCount;
    const coveragePct =
      totalOperationalExpenses > 0
        ? roundCurrency((matchedCount / totalOperationalExpenses) * 100)
        : 100;

    // Invoices that belong to the selected period and are not yet linked to any BBVA entry
    const periodInvoices = activeInvoices.filter((inv) => {
      const refDate = inv.invoiceDateMs ?? inv.emailDateMs;
      return refDate >= input.fromMs && refDate <= input.toMs;
    });
    const unlinkedInvoices = periodInvoices.filter((inv) => inv.linkedBbvaIds.length === 0);
    const unlinkedInvoicesTotalEur = roundCurrency(
      unlinkedInvoices.reduce((acc, inv) => acc + (inv.totalEur ?? 0), 0),
    );

    const suggestions = computeReconciliationSuggestions(bbvaOutflows, activeInvoices);

    return adminReconciliationOverviewResponseSchema.parse({
      bbvaEntries: bbvaOutflows,
      invoices: activeInvoices,
      suggestions,
      summary: {
        totalOperationalExpenses,
        matchedCount,
        partialCount,
        unmatchedCount,
        notRequiredCount,
        unmatchedTotalEur: roundCurrency(unmatchedTotalEur),
        partialMissingTotalEur: roundCurrency(partialMissingTotalEur),
        coveragePct,
        unlinkedInvoicesCount: unlinkedInvoices.length,
        unlinkedInvoicesTotalEur,
      },
    });
  });
}

/**
 * Bidirectionally links a group of BBVA entries (`bbvaIds`) with a group of supplier invoices (`invoiceIds`).
 * Supports 1:1, 1:N, N:1, and M:N without wiping unrelated links.
 */
export function reconcileBbvaInvoiceGroup(
  db: Db,
  input: AdminReconcileGroupInput,
): ResultAsync<AdminReconcileMutationResponse, ApiError> {
  const uniqueBbvaIds = Array.from(new Set(input.bbvaIds.map((s) => s.trim()).filter(Boolean)));
  const uniqueInvoiceIds = Array.from(
    new Set(input.invoiceIds.map((s) => s.trim()).filter(Boolean)),
  );

  if (uniqueBbvaIds.length === 0 || uniqueInvoiceIds.length === 0) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Debes seleccionar al menos un movimiento BBVA y una factura.",
      }),
    );
  }

  return fromMongoPromise(
    (async () => {
      const bbvaCol = db.collection<Record<string, unknown>>("bbva");
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const now = Date.now();

      for (const bbvaId of uniqueBbvaIds) {
        const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
        if (!bbvaDoc) continue;
        const mergedInvoiceIds = normalizeLinkedIdArray(
          [
            ...(Array.isArray(bbvaDoc.linkedInvoiceIds)
              ? bbvaDoc.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
              : []),
            ...uniqueInvoiceIds,
          ],
          typeof bbvaDoc.linkedInvoiceId === "string" ? bbvaDoc.linkedInvoiceId : null,
        );
        await bbvaCol.updateOne(
          { _id: bbvaDoc._id },
          {
            $set: {
              linkedInvoiceIds: mergedInvoiceIds,
              linkedInvoiceId: mergedInvoiceIds[0] ?? null,
              reconciled: true,
              invoiceNotRequired: false,
            },
          },
        );
      }

      for (const invoiceId of uniqueInvoiceIds) {
        const invDoc = await invoicesCol.findOne({ _id: toObjectIdIfValid(invoiceId) as ObjectId });
        if (!invDoc) continue;
        const mergedBbvaIds = normalizeLinkedIdArray(
          [
            ...(Array.isArray(invDoc.linkedBbvaIds)
              ? invDoc.linkedBbvaIds.filter((v): v is string => typeof v === "string")
              : []),
            ...uniqueBbvaIds,
          ],
          typeof invDoc.linkedBbvaId === "string" ? invDoc.linkedBbvaId : null,
        );
        const setFields: Record<string, unknown> = {
          linkedBbvaIds: mergedBbvaIds,
          linkedBbvaId: mergedBbvaIds[0] ?? null,
          updatedAt: now,
        };
        if (invDoc.status === "pending_review") {
          setFields.status = "confirmed";
        }
        await invoicesCol.updateOne({ _id: invDoc._id }, { $set: setFields });
      }

      return adminReconcileMutationResponseSchema.parse({
        linkedPairs: uniqueBbvaIds.length * uniqueInvoiceIds.length,
      });
    })(),
    "Failed to reconcile BBVA entries with supplier invoices",
  );
}

/**
 * Bidirectionally removes a single (bbvaId, invoiceId) link without disturbing other links on either record.
 */
export function unlinkBbvaInvoicePair(
  db: Db,
  input: AdminUnlinkReconciliationPairInput,
): ResultAsync<AdminReconcileMutationResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const bbvaCol = db.collection<Record<string, unknown>>("bbva");
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);

      const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(input.bbvaId) as ObjectId });
      if (bbvaDoc) {
        const remaining = normalizeLinkedIdArray(
          Array.isArray(bbvaDoc.linkedInvoiceIds)
            ? bbvaDoc.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
            : undefined,
          typeof bbvaDoc.linkedInvoiceId === "string" ? bbvaDoc.linkedInvoiceId : null,
        ).filter((id) => id !== input.invoiceId);
        await bbvaCol.updateOne(
          { _id: bbvaDoc._id },
          {
            $set: {
              linkedInvoiceIds: remaining,
              linkedInvoiceId: remaining[0] ?? null,
            },
          },
        );
      }

      const invDoc = await invoicesCol.findOne({
        _id: toObjectIdIfValid(input.invoiceId) as ObjectId,
      });
      if (invDoc) {
        const remaining = normalizeLinkedIdArray(
          Array.isArray(invDoc.linkedBbvaIds)
            ? invDoc.linkedBbvaIds.filter((v): v is string => typeof v === "string")
            : undefined,
          typeof invDoc.linkedBbvaId === "string" ? invDoc.linkedBbvaId : null,
        ).filter((id) => id !== input.bbvaId);
        await invoicesCol.updateOne(
          { _id: invDoc._id },
          {
            $set: {
              linkedBbvaIds: remaining,
              linkedBbvaId: remaining[0] ?? null,
              updatedAt: Date.now(),
            },
          },
        );
      }

      return adminReconcileMutationResponseSchema.parse({
        linkedPairs: 1,
      });
    })(),
    "Failed to unlink BBVA entry and supplier invoice",
  );
}
