import {
  adminSyncSuppliersResponseSchema,
  type AdminSyncSuppliersResponse,
  type ApiError,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { listAdminBbvaEntries } from "../adminFinance.js";
import { loadLearnedReconciliationPatterns } from "../bbvaReconciliation/learnedPatterns.js";
import { aggregateSupplierAnnualAudit } from "../bbvaReconciliation/supplierAnnualAudit.js";
import { listSupplierInvoices } from "../emailInvoiceSync.js";
import { runAutoDeduplicateSuppliers } from "./supplierMerge.js";
import {
  upsertSupplierContactFromSource,
  upsertSupplierFromInvoiceRecord,
} from "./supplierStorage.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export function syncSuppliersFromHistory(
  db: Db,
): ResultAsync<AdminSyncSuppliersResponse, ApiError> {
  const fromMs = Date.UTC(2020, 0, 1);
  const toMs = Date.now() + 30 * DAY_MS;

  return ResultAsync.combine([
    listAdminBbvaEntries(db, { fromMs, toMs }),
    listSupplierInvoices(db, { fromMs, toMs }),
    fromMongoPromise(
      loadLearnedReconciliationPatterns(db),
      "Failed to load learned patterns for supplier sync",
    ),
  ]).andThen(([bbvaRes, invoicesRes, learnedPatterns]) =>
    fromMongoPromise(
      (async () => {
        let createdCount = 0;
        let updatedCount = 0;
        const activeInvoices = invoicesRes.items.filter((inv) => inv.status !== "discarded");

        for (const inv of activeInvoices) {
          await upsertSupplierFromInvoiceRecord(db, inv);
        }

        const auditItems = aggregateSupplierAnnualAudit({
          bbvaOutflows: bbvaRes.items.filter((e) => e.amount < 0),
          activeInvoices,
          learnedPatterns,
        });

        for (const item of auditItems) {
          if (item.unmatchedBbva.length === 0 && item.invoicesCount === 0) continue;
          const res = await upsertSupplierContactFromSource(db, {
            supplierKey: item.supplierKey,
            name: item.supplierName,
            nif: item.supplierNif,
            aliases: item.unmatchedBbva.slice(0, 6).map((b) => b.description),
            source: "email_header",
          });
          if (res.created) createdCount += 1;
          else if (res.updatedFields.length > 0) updatedCount += 1;
        }

        const dedup = await runAutoDeduplicateSuppliers(db);
        return adminSyncSuppliersResponseSchema.parse({
          createdCount,
          updatedCount,
          mergedCount: dedup.removedSuppliersCount,
          totalSuppliers: dedup.totalSuppliers,
        });
      })(),
      "Failed to synchronize suppliers from history",
    ),
  );
}
