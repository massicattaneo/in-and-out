import {
  apiError,
  CANONICAL_PUBLIC_WEB_ORIGIN,
  cancelNewsletterCampaignInputSchema,
  createNewsletterCampaignInputSchema,
  newsletterAudienceFilterSchema,
  sendTestNewsletterInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import { ResultAsync } from "neverthrow";
import { processNewsletterQueue } from "../../jobs/newsletterQueue.js";
import {
  cancelNewsletterCampaign,
  createNewsletterCampaign,
  estimateNewsletterAudience,
  listNewsletterCampaigns,
  sendTestNewsletterEmail,
} from "../../repositories/adminNewsletters.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminNewslettersRouter = router({
  estimateAudience: desktopAdminProcedure
    .input(newsletterAudienceFilterSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "estimateAudience",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                estimateNewsletterAudience(mongodb, input, {
                  dailyLimit: ctx.newsletterDailyLimit ?? 285,
                  brevo: ctx.brevo,
                }),
                "Failed to estimate newsletter audience",
              ),
          })
          .run()
          .map(({ estimateAudience }) => estimateAudience),
      );
    }),
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "campaignsList",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              listNewsletterCampaigns(mongodb, {
                dailyLimit: ctx.newsletterDailyLimit ?? 285,
                brevo: ctx.brevo,
              }),
              "Failed to list newsletter campaigns",
            ),
        })
        .run()
        .map(({ campaignsList }) => campaignsList),
    );
  }),
  create: desktopAdminProcedure
    .input(createNewsletterCampaignInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createCampaign",
            execute: ({ mongodb, desktopUser }) =>
              createNewsletterCampaign(mongodb, input, {
                createdBy: desktopUser.name,
              }),
          })
          .run()
          .map(({ createCampaign }) => createCampaign),
      );
    }),
  sendTest: desktopAdminProcedure
    .input(sendTestNewsletterInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "sendTest",
            execute: () =>
              ResultAsync.fromPromise(
                sendTestNewsletterEmail(input, {
                  mailer: ctx.mailer,
                  newsletterTokens: ctx.newsletterTokens,
                  webOrigin: ctx.webOrigin ?? CANONICAL_PUBLIC_WEB_ORIGIN,
                  apiOrigin: ctx.apiOrigin,
                }),
                (error) =>
                  apiError({
                    code: "INTERNAL_SERVER_ERROR",
                    service: "newsletter-mailer",
                    message:
                      error instanceof Error && error.message
                        ? error.message
                        : "Failed to send test newsletter email",
                    originalError: error,
                  }),
              ),
          })
          .run()
          .map(({ sendTest }) => sendTest),
      );
    }),
  cancel: desktopAdminProcedure
    .input(cancelNewsletterCampaignInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cancelCampaign",
            execute: ({ mongodb }) => cancelNewsletterCampaign(mongodb, input.id),
          })
          .run()
          .map(({ cancelCampaign }) => cancelCampaign),
      );
    }),
  processNow: desktopAdminProcedure.mutation(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "processQueue",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              processNewsletterQueue({
                db: mongodb,
                mailer: ctx.mailer,
                brevo: ctx.brevo,
                newsletterTokens: ctx.newsletterTokens,
                webOrigin: ctx.webOrigin ?? CANONICAL_PUBLIC_WEB_ORIGIN,
                apiOrigin: ctx.apiOrigin,
                dailyLimit: ctx.newsletterDailyLimit ?? 285,
              }),
              "Failed to process newsletter queue",
            ),
        })
        .run()
        .map(({ processQueue }) => processQueue),
    );
  }),
});
