import {
  newsletterRequestUnsubscribeInputSchema,
  newsletterSubscribeInputSchema,
  newsletterTokenInputSchema,
  unwrapOrThrowTRPC,
  type ApiError,
  type AuthSessionUser,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { createNewsletterTokenService } from "../../newsletter/tokens.js";
import { resolveAuthenticatedCustomer } from "../../repositories/customerAccount.js";
import {
  confirmNewsletterSubscription,
  fetchAuthenticatedNewsletterStatus,
  requestNewsletterUnsubscribe,
  subscribeToNewsletter,
  unsubscribeNewsletterWithToken,
} from "../../repositories/newsletter.js";
import { fromMongoPromise } from "../helpers.js";
import { protectedProcedure, publicProcedure, router, type TrpcContext } from "../trpc.js";

function resolveOptionalSessionCustomer(
  mongodb: Db,
  session: TrpcContext["session"],
): ResultAsync<AuthSessionUser | null, ApiError> {
  return fromMongoPromise<AuthSessionUser | null>(
    session?.user ? resolveAuthenticatedCustomer(mongodb, session.user) : Promise.resolve(null),
    "Failed to resolve customer session",
  );
}

export const newsletterRouter = router({
  myStatus: protectedProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "status",
          execute: ({ mongodb, customer }) =>
            fromMongoPromise(
              fetchAuthenticatedNewsletterStatus(mongodb, customer),
              "Failed to load newsletter subscription status",
            ),
        })
        .run()
        .map(({ status }) => status),
    );
  }),
  subscribe: publicProcedure.input(newsletterSubscribeInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "optionalCustomer",
          execute: ({ mongodb }) => resolveOptionalSessionCustomer(mongodb, ctx.session),
        })
        .step({
          name: "subscription",
          execute: ({ mongodb, optionalCustomer }) =>
            subscribeToNewsletter(mongodb, input, {
              mailer: ctx.mailer,
              tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
              webOrigin: ctx.webOrigin ?? "http://localhost:3000",
              apiOrigin: ctx.apiOrigin,
              authenticatedCustomer: optionalCustomer,
            }),
        })
        .run()
        .map(({ subscription }) => subscription),
    );
  }),
  confirm: publicProcedure.input(newsletterTokenInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "confirmation",
          execute: ({ mongodb }) =>
            confirmNewsletterSubscription(mongodb, input.token, {
              mailer: ctx.mailer,
              tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
              webOrigin: ctx.webOrigin ?? "http://localhost:3000",
              apiOrigin: ctx.apiOrigin,
            }),
        })
        .run()
        .map(({ confirmation }) => confirmation),
    );
  }),
  requestUnsubscribe: publicProcedure
    .input(newsletterRequestUnsubscribeInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "optionalCustomer",
            execute: ({ mongodb }) => resolveOptionalSessionCustomer(mongodb, ctx.session),
          })
          .step({
            name: "unsubscribeRequest",
            execute: ({ mongodb, optionalCustomer }) =>
              requestNewsletterUnsubscribe(mongodb, input, {
                mailer: ctx.mailer,
                tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
                webOrigin: ctx.webOrigin ?? "http://localhost:3000",
                apiOrigin: ctx.apiOrigin,
                authenticatedCustomer: optionalCustomer,
              }),
          })
          .run()
          .map(({ unsubscribeRequest }) => unsubscribeRequest),
      );
    }),
  unsubscribeWithToken: publicProcedure
    .input(newsletterTokenInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "unsubscribed",
            execute: ({ mongodb }) =>
              unsubscribeNewsletterWithToken(mongodb, input.token, {
                tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
              }),
          })
          .run()
          .map(({ unsubscribed }) => unsubscribed),
      );
    }),
});
