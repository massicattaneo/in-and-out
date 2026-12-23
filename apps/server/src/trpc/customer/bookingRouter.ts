import {
  bookingAvailabilityInputSchema,
  cancelBookingInputSchema,
  createBookingInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  cancelCustomerBooking,
  createCustomerBooking,
  fetchBookingAvailability,
} from "../../repositories/booking.js";
import { fromMongoPromise } from "../helpers.js";
import { protectedProcedure, publicProcedure, router } from "../trpc.js";

export const bookingRouter = router({
  availability: publicProcedure.input(bookingAvailabilityInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "availability",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchBookingAvailability(mongodb, input.date, input.treatmentIds),
              "Failed to compute booking availability",
            ),
        })
        .run()
        .map(({ availability }) => availability),
    );
  }),
  create: protectedProcedure.input(createBookingInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "booking",
          execute: ({ mongodb, customer }) =>
            createCustomerBooking(mongodb, customer, input, { mailer: ctx.mailer }),
        })
        .run()
        .map(({ booking }) => booking),
    );
  }),
  cancel: protectedProcedure.input(cancelBookingInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "cancellation",
          execute: ({ mongodb, customer }) => cancelCustomerBooking(mongodb, customer, input),
        })
        .run()
        .map(({ cancellation }) => cancellation),
    );
  }),
});
