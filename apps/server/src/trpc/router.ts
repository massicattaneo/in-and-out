import { apiError, unwrapOrThrowTRPC, type ApiError } from "@in-and-out/domain";
import { ResultAsync } from "neverthrow";
import {
  buildPublicCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
} from "../repositories/centers.js";
import {
  buildMostRequestedTreatments,
  buildPublicTreatments,
  fetchActiveTreatmentPromotions,
  fetchActiveTreatments,
  fetchTopRequestedTreatmentIds,
} from "../repositories/treatments.js";
import { publicProcedure, router } from "./trpc.js";

function fromMongoPromise<T>(promise: Promise<T>, message: string): ResultAsync<T, ApiError> {
  return ResultAsync.fromPromise(promise, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message,
      service: "mongodb",
      originalError: error,
    }),
  );
}

export const appRouter = router({
  centers: router({
    list: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "centers",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchActivePhysicalCenters(mongodb),
                "Failed to load beauty centers",
              ),
          })
          .step({
            name: "weeklyHours",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                deriveWeeklyHoursByCenter(mongodb),
                "Failed to load weekly opening hours",
              ),
          })
          .run()
          .map(({ centers, weeklyHours }) => buildPublicCenters(centers, weeklyHours)),
      );
    }),
  }),
  treatments: router({
    list: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "treatments",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(fetchActiveTreatments(mongodb), "Failed to load treatments"),
          })
          .step({
            name: "promotions",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchActiveTreatmentPromotions(mongodb),
                "Failed to load active promotions",
              ),
          })
          .run()
          .map(({ treatments, promotions }) => buildPublicTreatments(treatments, promotions)),
      );
    }),
    mostRequested: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "treatments",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(fetchActiveTreatments(mongodb), "Failed to load treatments"),
          })
          .step({
            name: "promotions",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchActiveTreatmentPromotions(mongodb),
                "Failed to load active promotions",
              ),
          })
          .step({
            name: "bookingCounts",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchTopRequestedTreatmentIds(mongodb),
                "Failed to load booking popularity",
              ),
          })
          .run()
          .map(({ treatments, promotions, bookingCounts }) =>
            buildMostRequestedTreatments(treatments, promotions, bookingCounts, 5),
          ),
      );
    }),
  }),
});

export type AppRouter = typeof appRouter;
