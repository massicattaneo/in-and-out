import {
  desktopBookingByIdInputSchema,
  desktopBookingCreateInputSchema,
  desktopBookingDeleteInputSchema,
  desktopBookingExceptionInputSchema,
  desktopBookingsDayInputSchema,
  desktopBookingUpdateInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import { resolveDesktopAllowedCenters } from "../../repositories/desktopAuth.js";
import {
  createDesktopBooking,
  deleteDesktopBooking,
  fetchDesktopBookingById,
  fetchDesktopBookingsDay,
  fetchDesktopBookingsDayRevision,
  updateDesktopBooking,
  upsertDesktopCalendarException,
} from "../../repositories/desktopBookings.js";
import { fetchDesktopTodayBookings } from "../../repositories/desktopClients.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopCenterProcedure, router } from "../trpc.js";

export const desktopBookingsRouter = router({
  today: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "todayBookings",
          execute: ({ mongodb, desktopUser }) =>
            fromMongoPromise(
              fetchDesktopTodayBookings(mongodb, {
                allowedCenters: resolveDesktopAllowedCenters(desktopUser),
              }),
              "Failed to load today's bookings",
            ),
        })
        .run()
        .map(({ todayBookings }) => todayBookings),
    );
  }),
  day: desktopCenterProcedure.input(desktopBookingsDayInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bookingsDay",
          execute: ({ mongodb, desktopUser }) =>
            fromMongoPromise(
              fetchDesktopBookingsDay(mongodb, desktopUser, input.date),
              "Failed to load day bookings",
            ),
        })
        .run()
        .map(({ bookingsDay }) => bookingsDay),
    );
  }),
  dayRevision: desktopCenterProcedure
    .input(desktopBookingsDayInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "bookingsDayRevision",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchDesktopBookingsDayRevision(mongodb, input.date),
                "Failed to load day revision",
              ),
          })
          .run()
          .map(({ bookingsDayRevision }) => bookingsDayRevision),
      );
    }),
  byId: desktopCenterProcedure.input(desktopBookingByIdInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bookingById",
          execute: ({ mongodb }) => fetchDesktopBookingById(mongodb, input),
        })
        .run()
        .map(({ bookingById }) => bookingById),
    );
  }),
  create: desktopCenterProcedure
    .input(desktopBookingCreateInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createBooking",
            execute: ({ mongodb, desktopUser }) =>
              createDesktopBooking(mongodb, desktopUser, input, {
                mailer: ctx.mailer,
              }),
          })
          .run()
          .map(({ createBooking }) => createBooking),
      );
    }),
  update: desktopCenterProcedure
    .input(desktopBookingUpdateInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updateBooking",
            execute: ({ mongodb, desktopUser }) =>
              updateDesktopBooking(mongodb, desktopUser, input),
          })
          .run()
          .map(({ updateBooking }) => updateBooking),
      );
    }),
  delete: desktopCenterProcedure
    .input(desktopBookingDeleteInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deleteBooking",
            execute: ({ mongodb, desktopUser }) =>
              deleteDesktopBooking(mongodb, desktopUser, input),
          })
          .run()
          .map(({ deleteBooking }) => deleteBooking),
      );
    }),
  upsertException: desktopCenterProcedure
    .input(desktopBookingExceptionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "upsertCalendarException",
            execute: ({ mongodb }) => upsertDesktopCalendarException(mongodb, input),
          })
          .run()
          .map(({ upsertCalendarException }) => upsertCalendarException),
      );
    }),
});
