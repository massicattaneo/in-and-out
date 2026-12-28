import {
  adminQuarterTaxSettingsSchema,
  adminVatRulesListResponseSchema,
  apiError,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminDeleteVatRuleInput,
  type AdminQuarterTaxSettings,
  type AdminUpdateBbvaEntryTaxInput,
  type AdminUpdateQuarterTaxSettingsInput,
  type AdminUpsertVatRuleInput,
  type AdminVatRule,
  type AdminVatRulesListResponse,
  type ApiError,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { loadLinkedSupplierInvoicesMap } from "../emailInvoiceSync.js";
import { BUILTIN_VAT_RULES } from "../vatCalculator.js";
import {
  collectLinkedInvoiceIdsFromDocs,
  fetchUserVatRules,
  fetchWorkerFullNames,
  normalizeBbvaDoc,
  normalizeVatRuleDoc,
} from "./bbvaNormalization.js";
import { buildMongoIdFilter } from "./mongoFilters.js";

interface BbvaTaxUpdateBuckets {
  $set: Record<string, unknown>;
  $unset: Record<string, "" | 1>;
}

function assignNullableTrimmedString(
  buckets: BbvaTaxUpdateBuckets,
  field: string,
  value: string | null | undefined,
): void {
  if (value === undefined) return;
  if (value === null || value.trim() === "") {
    buckets.$unset[field] = "";
    return;
  }
  buckets.$set[field] = value.trim();
}

function assignNullableRoundedCurrency(
  buckets: BbvaTaxUpdateBuckets,
  field: string,
  value: number | null | undefined,
): void {
  if (value === undefined) return;
  if (value === null) {
    buckets.$unset[field] = "";
    return;
  }
  buckets.$set[field] = roundCurrency(value);
}

function applyManualTaxOverrides(
  buckets: BbvaTaxUpdateBuckets,
  input: AdminUpdateBbvaEntryTaxInput,
): void {
  if (input.type !== undefined) {
    buckets.$set.type = input.type;
    buckets.$set.manualType = true;
  }
  if (input.vatProfile !== undefined) {
    buckets.$set.vatProfile = input.vatProfile;
    buckets.$set.manualVatProfile = input.vatProfile;
  }
  if (input.expenseCategory !== undefined) {
    if (input.expenseCategory === null) buckets.$unset.manualExpenseCategory = "";
    else buckets.$set.manualExpenseCategory = input.expenseCategory;
  }
  assignNullableTrimmedString(buckets, "supplierName", input.supplierName);
  assignNullableRoundedCurrency(buckets, "customBaseEur", input.customBaseEur);
  assignNullableRoundedCurrency(buckets, "customVatEur", input.customVatEur);
}

function buildBbvaTaxUpdateDoc(input: AdminUpdateBbvaEntryTaxInput): Record<string, unknown> {
  const buckets: BbvaTaxUpdateBuckets = { $set: {}, $unset: {} };

  if (input.reconciled !== undefined) buckets.$set.reconciled = input.reconciled;
  if (input.invoiceNotRequired !== undefined) {
    buckets.$set.invoiceNotRequired = input.invoiceNotRequired;
  }
  if (input.invoiceDifferenceAccepted !== undefined) {
    buckets.$set.invoiceDifferenceAccepted = input.invoiceDifferenceAccepted;
  }
  assignNullableTrimmedString(buckets, "supplierNote", input.supplierNote);

  if (input.resetToAuto) {
    buckets.$unset.manualType = "";
    buckets.$unset.manualVatProfile = "";
    buckets.$unset.customBaseEur = "";
    buckets.$unset.customVatEur = "";
    buckets.$unset.manualExpenseCategory = "";
    buckets.$unset.supplierName = "";
  } else {
    applyManualTaxOverrides(buckets, input);
  }

  const updateDoc: Record<string, unknown> = {};
  if (Object.keys(buckets.$set).length > 0) updateDoc.$set = buckets.$set;
  if (Object.keys(buckets.$unset).length > 0) updateDoc.$unset = buckets.$unset;
  return updateDoc;
}

export function updateAdminBbvaEntryTax(
  db: Db,
  input: AdminUpdateBbvaEntryTaxInput,
): ResultAsync<AdminBbvaEntry, ApiError> {
  const filter = buildMongoIdFilter(input.id);
  const updateDoc = buildBbvaTaxUpdateDoc(input);

  return fromMongoPromise(
    (async () => {
      if (Object.keys(updateDoc).length > 0) {
        await db.collection("bbva").updateOne(filter, updateDoc);
      }
      const [updatedDoc, userRules, workerFullNames] = await Promise.all([
        db.collection<Record<string, unknown>>("bbva").findOne(filter),
        fetchUserVatRules(db),
        fetchWorkerFullNames(db),
      ]);
      const linkedIds = updatedDoc ? collectLinkedInvoiceIdsFromDocs([updatedDoc]) : [];
      const linkedInvoicesById =
        linkedIds.length > 0 ? await loadLinkedSupplierInvoicesMap(db, linkedIds) : undefined;
      return { updatedDoc, userRules, workerFullNames, linkedInvoicesById };
    })(),
    "Failed to update BBVA entry tax classification",
  ).andThen(({ updatedDoc, userRules, workerFullNames, linkedInvoicesById }) => {
    if (!updatedDoc) {
      return errAsync<AdminBbvaEntry, ApiError>(
        apiError({ code: "NOT_FOUND", service: "adminFinance", message: "BBVA entry not found" }),
      );
    }
    const normalized = normalizeBbvaDoc(updatedDoc, {
      userRules,
      linkedInvoicesById,
      workerFullNames,
    });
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
  nowMs?: number,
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

  const now = nowMs ?? Date.now();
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
        return db.collection<Record<string, unknown>>("vat_rules").findOne(filter);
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
  nowMs?: number,
): ResultAsync<AdminQuarterTaxSettings, ApiError> {
  const payload = {
    quarterKey: input.quarterKey,
    carryOverVatCreditEur: roundCurrency(Math.max(0, input.carryOverVatCreditEur)),
    notes: input.notes?.trim() ?? "",
    updatedAt: nowMs ?? Date.now(),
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
