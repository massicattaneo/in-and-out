import {
  dismissFeedbackInputSchema,
  reviewsPageInputSchema,
  submitReviewInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  dismissAppointmentFeedback,
  findPendingAppointmentFeedback,
  listPublicReviews,
  submitCustomerReview,
} from "../../repositories/reviews.js";
import { fromMongoPromise } from "../helpers.js";
import { protectedProcedure, publicProcedure, router } from "../trpc.js";

export const reviewsRouter = router({
  list: publicProcedure.input(reviewsPageInputSchema.optional()).query(({ ctx, input }) => {
    const offset = input?.offset ?? 0;
    const limit = input?.limit ?? 12;
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "reviewsPage",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              listPublicReviews(mongodb, { offset, limit }),
              "Failed to load customer reviews",
            ),
        })
        .run()
        .map(({ reviewsPage }) => reviewsPage),
    );
  }),
  pendingFeedback: protectedProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "pendingFeedback",
          execute: ({ mongodb, customer }) =>
            fromMongoPromise(
              findPendingAppointmentFeedback(mongodb, customer),
              "Failed to check pending appointment feedback",
            ),
        })
        .run()
        .map(({ pendingFeedback }) => pendingFeedback),
    );
  }),
  submit: protectedProcedure.input(submitReviewInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "review",
          execute: ({ mongodb, customer }) => submitCustomerReview(mongodb, customer, input),
        })
        .run()
        .map(({ review }) => review),
    );
  }),
  dismissFeedback: protectedProcedure
    .input(dismissFeedbackInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "dismissed",
            execute: ({ mongodb, customer }) =>
              fromMongoPromise(
                dismissAppointmentFeedback(mongodb, customer, input.bookingId),
                "Failed to dismiss appointment feedback",
              ),
          })
          .run()
          .map(({ dismissed }) => dismissed),
      );
    }),
});
