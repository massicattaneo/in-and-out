import {
  adminDeleteSupplierInputSchema,
  adminEnrichSupplierFromInvoicesInputSchema,
  adminFinancePeriodInputSchema,
  adminInvoiceRequestHistoryInputSchema,
  adminListSuppliersInputSchema,
  adminMergeSuppliersInputSchema,
  adminSendInvoiceRequestInputSchema,
  adminSendInvoiceRequestsBatchInputSchema,
  adminUpsertSupplierInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  deduplicateAdminSuppliers,
  deleteAdminSupplier,
  enrichSupplierFromInvoices,
  getMissingInvoiceGroups,
  listAdminSuppliers,
  listInvoiceRequestHistory,
  mergeAdminSuppliers,
  sendAdminInvoiceRequest,
  sendAdminInvoiceRequestsBatch,
  syncSuppliersFromHistory,
  upsertAdminSupplier,
} from "../../repositories/suppliers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const financeSuppliersRouter = router({
  list: desktopAdminProcedure
    .input(adminListSuppliersInputSchema)
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "suppliers",
            execute: ({ mongodb }) => listAdminSuppliers(mongodb, input, ctx.emailInvoices),
          })
          .run()
          .map(({ suppliers }) => suppliers),
      ),
    ),
  upsert: desktopAdminProcedure
    .input(adminUpsertSupplierInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "supplier",
            execute: ({ mongodb }) => upsertAdminSupplier(mongodb, input),
          })
          .run()
          .map(({ supplier }) => supplier),
      ),
    ),
  delete: desktopAdminProcedure
    .input(adminDeleteSupplierInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deleted",
            execute: ({ mongodb }) => deleteAdminSupplier(mongodb, input),
          })
          .run()
          .map(({ deleted }) => deleted),
      ),
    ),
  merge: desktopAdminProcedure
    .input(adminMergeSuppliersInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "merged",
            execute: ({ mongodb }) => mergeAdminSuppliers(mongodb, input),
          })
          .run()
          .map(({ merged }) => merged),
      ),
    ),
  deduplicate: desktopAdminProcedure.mutation(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "dedupResult",
          execute: ({ mongodb }) => deduplicateAdminSuppliers(mongodb),
        })
        .run()
        .map(({ dedupResult }) => dedupResult),
    ),
  ),
  syncFromHistory: desktopAdminProcedure.mutation(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "syncResult",
          execute: ({ mongodb }) => syncSuppliersFromHistory(mongodb),
        })
        .run()
        .map(({ syncResult }) => syncResult),
    ),
  ),
  enrichFromInvoices: desktopAdminProcedure
    .input(adminEnrichSupplierFromInvoicesInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "enriched",
            execute: ({ mongodb }) =>
              enrichSupplierFromInvoices(mongodb, input, ctx.emailInvoices),
          })
          .run()
          .map(({ enriched }) => enriched),
      ),
    ),
  missingGroups: desktopAdminProcedure
    .input(adminFinancePeriodInputSchema)
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "missingGroups",
            execute: ({ mongodb }) =>
              getMissingInvoiceGroups(mongodb, input, {
                mailer: ctx.invoiceRequestMailer ?? ctx.mailer,
                emailInvoices: ctx.emailInvoices,
              }),
          })
          .run()
          .map(({ missingGroups }) => missingGroups),
      ),
    ),
  sendRequest: desktopAdminProcedure
    .input(adminSendInvoiceRequestInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "sentRequest",
            execute: ({ mongodb, desktopUser }) =>
              sendAdminInvoiceRequest(mongodb, input, {
                mailer: ctx.invoiceRequestMailer ?? ctx.mailer,
                emailInvoices: ctx.emailInvoices,
                sentByEmail: desktopUser.otp[0] ?? null,
              }),
          })
          .run()
          .map(({ sentRequest }) => sentRequest),
      ),
    ),
  sendRequestsBatch: desktopAdminProcedure
    .input(adminSendInvoiceRequestsBatchInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "batchResult",
            execute: ({ mongodb, desktopUser }) =>
              sendAdminInvoiceRequestsBatch(mongodb, input, {
                mailer: ctx.invoiceRequestMailer ?? ctx.mailer,
                emailInvoices: ctx.emailInvoices,
                sentByEmail: desktopUser.otp[0] ?? null,
              }),
          })
          .run()
          .map(({ batchResult }) => batchResult),
      ),
    ),
  requestHistory: desktopAdminProcedure
    .input(adminInvoiceRequestHistoryInputSchema)
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "history",
            execute: ({ mongodb }) => listInvoiceRequestHistory(mongodb, input.supplierKey),
          })
          .run()
          .map(({ history }) => history),
      ),
    ),
});
