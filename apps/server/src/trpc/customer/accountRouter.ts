import {
  deleteCustomerAccountInputSchema,
  requestCustomerOrderInvoiceInputSchema,
  unwrapOrThrowTRPC,
  updateCustomerProfileInputSchema,
} from "@in-and-out/domain";
import { createBillTokenService } from "../../pdf/billToken.js";
import {
  deleteCustomerAccount,
  fetchCustomerAccountOverview,
  requestCustomerOrderInvoice,
  updateCustomerProfile,
} from "../../repositories/customerAccount.js";
import { fromMongoPromise } from "../helpers.js";
import { protectedProcedure, router } from "../trpc.js";

export const accountRouter = router({
  overview: protectedProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "overview",
          execute: ({ mongodb, customer }) =>
            fromMongoPromise(
              fetchCustomerAccountOverview(mongodb, customer, {
                orderReceiptTokens: ctx.orderReceiptTokens,
                billTokens: ctx.billTokens ?? createBillTokenService(),
              }),
              "Failed to load customer account overview",
            ),
        })
        .run()
        .map(({ overview }) => overview),
    );
  }),
  updateProfile: protectedProcedure
    .input(updateCustomerProfileInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "profile",
            execute: ({ mongodb, customer }) =>
              fromMongoPromise(
                updateCustomerProfile(mongodb, customer, input),
                "Failed to update customer profile",
              ),
          })
          .run()
          .map(({ profile }) => profile),
      );
    }),
  requestOrderInvoice: protectedProcedure
    .input(requestCustomerOrderInvoiceInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "invoice",
            execute: ({ mongodb, customer }) =>
              requestCustomerOrderInvoice(mongodb, customer, input, {
                billTokens: ctx.billTokens ?? createBillTokenService(),
                mailer: ctx.mailer,
                apiOrigin: ctx.apiOrigin,
                webOrigin: ctx.webOrigin,
              }),
          })
          .run()
          .map(({ invoice }) => invoice),
      );
    }),
  deleteAccount: protectedProcedure.input(deleteCustomerAccountInputSchema).mutation(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deleted",
          execute: ({ mongodb, customer }) =>
            deleteCustomerAccount(mongodb, customer, { mailer: ctx.mailer }),
        })
        .run()
        .map(({ deleted }) => deleted),
    );
  }),
});
