import {
  adminBenefitsInputSchema,
  adminDeleteVatRuleInputSchema,
  adminExtractSupplierInvoiceAiInputSchema,
  adminFinancePeriodInputSchema,
  adminGenerateBillsInputSchema,
  adminListSupplierInvoicesInputSchema,
  adminQuarterPreviewInputSchema,
  adminReconcileGroupInputSchema,
  adminSupplierAnnualAuditInputSchema,
  adminSyncEmailInvoicesInputSchema,
  adminUnlinkReconciliationPairInputSchema,
  adminUpdateBbvaEntryTaxInputSchema,
  adminUpdateQuarterTaxSettingsInputSchema,
  adminUpdateSupplierInvoiceInputSchema,
  adminUpsertVatRuleInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  deleteAdminVatRule,
  generateAdminQuarterBills,
  getAdminBenefitsPreview,
  getAdminQuarterPreview,
  listAdminBbvaEntries,
  listAdminVatRules,
  reclassifyAdminBbvaEntries,
  updateAdminBbvaEntryTax,
  updateAdminQuarterTaxSettings,
  upsertAdminVatRule,
} from "../../repositories/adminFinance.js";
import {
  autoReconcileAdminPeriod,
  getAdminReconciliationOverview,
  getSupplierAnnualAudit,
  reconcileBbvaInvoiceGroup,
  unlinkBbvaInvoicePair,
} from "../../repositories/bbvaReconciliation.js";
import {
  extractSupplierInvoiceWithAi,
  getEmailSyncStatus,
  listSupplierInvoices,
  syncEmailInvoices,
  updateSupplierInvoice,
} from "../../repositories/emailInvoiceSync.js";
import { desktopAdminProcedure, router } from "../trpc.js";
import { financeSuppliersRouter } from "./financeSuppliersRouter.js";

export const adminFinanceRouter = router({
  bbvaList: desktopAdminProcedure.input(adminFinancePeriodInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bbvaList",
          execute: ({ mongodb }) => listAdminBbvaEntries(mongodb, input),
        })
        .run()
        .map(({ bbvaList }) => bbvaList),
    );
  }),
  quarterPreview: desktopAdminProcedure
    .input(adminQuarterPreviewInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "quarterPreview",
            execute: ({ mongodb }) => getAdminQuarterPreview(mongodb, input),
          })
          .run()
          .map(({ quarterPreview }) => quarterPreview),
      );
    }),
  updateBbvaTax: desktopAdminProcedure
    .input(adminUpdateBbvaEntryTaxInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updatedBbva",
            execute: ({ mongodb }) => updateAdminBbvaEntryTax(mongodb, input),
          })
          .run()
          .map(({ updatedBbva }) => updatedBbva),
      );
    }),
  reclassifyBbva: desktopAdminProcedure
    .input(adminFinancePeriodInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reclassified",
            execute: ({ mongodb }) => reclassifyAdminBbvaEntries(mongodb, input),
          })
          .run()
          .map(({ reclassified }) => reclassified),
      );
    }),
  vatRulesList: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "vatRules",
          execute: ({ mongodb }) => listAdminVatRules(mongodb),
        })
        .run()
        .map(({ vatRules }) => vatRules),
    );
  }),
  upsertVatRule: desktopAdminProcedure
    .input(adminUpsertVatRuleInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "vatRule",
            execute: ({ mongodb }) => upsertAdminVatRule(mongodb, input),
          })
          .run()
          .map(({ vatRule }) => vatRule),
      );
    }),
  deleteVatRule: desktopAdminProcedure
    .input(adminDeleteVatRuleInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deleted",
            execute: ({ mongodb }) => deleteAdminVatRule(mongodb, input),
          })
          .run()
          .map(({ deleted }) => deleted),
      );
    }),
  updateQuarterTaxSettings: desktopAdminProcedure
    .input(adminUpdateQuarterTaxSettingsInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "quarterTaxSettings",
            execute: ({ mongodb }) => updateAdminQuarterTaxSettings(mongodb, input),
          })
          .run()
          .map(({ quarterTaxSettings }) => quarterTaxSettings),
      );
    }),
  generateBills: desktopAdminProcedure
    .input(adminGenerateBillsInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "generatedBills",
            execute: ({ mongodb }) => generateAdminQuarterBills(mongodb, input),
          })
          .run()
          .map(({ generatedBills }) => generatedBills),
      );
    }),
  benefitsPreview: desktopAdminProcedure.input(adminBenefitsInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "benefitsPreview",
          execute: ({ mongodb }) => getAdminBenefitsPreview(mongodb, input),
        })
        .run()
        .map(({ benefitsPreview }) => benefitsPreview),
    );
  }),
  emailSyncStatus: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "emailSyncStatus",
          execute: ({ mongodb }) => getEmailSyncStatus(mongodb, ctx.emailInvoices),
        })
        .run()
        .map(({ emailSyncStatus }) => emailSyncStatus),
    );
  }),
  syncEmailInvoices: desktopAdminProcedure
    .input(adminSyncEmailInvoicesInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "syncEmailInvoices",
            execute: ({ mongodb }) => syncEmailInvoices(mongodb, input, ctx.emailInvoices),
          })
          .run()
          .map(({ syncEmailInvoices }) => syncEmailInvoices),
      );
    }),
  listSupplierInvoices: desktopAdminProcedure
    .input(adminListSupplierInvoicesInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "supplierInvoices",
            execute: ({ mongodb }) => listSupplierInvoices(mongodb, input),
          })
          .run()
          .map(({ supplierInvoices }) => supplierInvoices),
      );
    }),
  updateSupplierInvoice: desktopAdminProcedure
    .input(adminUpdateSupplierInvoiceInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updatedSupplierInvoice",
            execute: ({ mongodb }) => updateSupplierInvoice(mongodb, input),
          })
          .run()
          .map(({ updatedSupplierInvoice }) => updatedSupplierInvoice),
      );
    }),
  extractSupplierInvoiceWithAi: desktopAdminProcedure
    .input(adminExtractSupplierInvoiceAiInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "extractedSupplierInvoice",
            execute: ({ mongodb }) =>
              extractSupplierInvoiceWithAi(mongodb, input.id, ctx.emailInvoices),
          })
          .run()
          .map(({ extractedSupplierInvoice }) => extractedSupplierInvoice),
      );
    }),
  reconciliationOverview: desktopAdminProcedure
    .input(adminFinancePeriodInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reconciliationOverview",
            execute: ({ mongodb }) => getAdminReconciliationOverview(mongodb, input),
          })
          .run()
          .map(({ reconciliationOverview }) => reconciliationOverview),
      );
    }),
  reconcileGroup: desktopAdminProcedure
    .input(adminReconcileGroupInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reconciledGroup",
            execute: ({ mongodb }) => reconcileBbvaInvoiceGroup(mongodb, input),
          })
          .run()
          .map(({ reconciledGroup }) => reconciledGroup),
      );
    }),
  unlinkReconciliationPair: desktopAdminProcedure
    .input(adminUnlinkReconciliationPairInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "unlinkedPair",
            execute: ({ mongodb }) => unlinkBbvaInvoicePair(mongodb, input),
          })
          .run()
          .map(({ unlinkedPair }) => unlinkedPair),
      );
    }),
  autoReconcile: desktopAdminProcedure
    .input(adminFinancePeriodInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "autoReconcile",
            execute: ({ mongodb }) => autoReconcileAdminPeriod(mongodb, input),
          })
          .run()
          .map(({ autoReconcile }) => autoReconcile),
      );
    }),
  supplierAnnualAudit: desktopAdminProcedure
    .input(adminSupplierAnnualAuditInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "supplierAnnualAudit",
            execute: ({ mongodb }) => getSupplierAnnualAudit(mongodb, input, ctx.emailInvoices),
          })
          .run()
          .map(({ supplierAnnualAudit }) => supplierAnnualAudit),
      );
    }),
  suppliers: financeSuppliersRouter,
});
