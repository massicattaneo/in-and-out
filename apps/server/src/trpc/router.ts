import { apiError, unwrapOrThrowTRPC, type ApiError } from "@in-and-out/domain";
import { ResultAsync } from "neverthrow";
import {
  buildPublicCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
} from "../repositories/centers.js";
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
  health: router({
    check: publicProcedure.query(() => ({
      ok: true as const,
    })),
  }),
  centers: router({
    list: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "centers",
            parallel: true,
            execute: ({ dbCheck }) =>
              fromMongoPromise(
                fetchActivePhysicalCenters(dbCheck),
                "Failed to load beauty centers",
              ),
          })
          .step({
            name: "weeklyHours",
            parallel: true,
            execute: ({ dbCheck }) =>
              fromMongoPromise(
                deriveWeeklyHoursByCenter(dbCheck),
                "Failed to load weekly opening hours",
              ),
          })
          .run()
          .map(({ centers, weeklyHours }) => buildPublicCenters(centers, weeklyHours)),
      );
    }),
  }),
});

export type AppRouter = typeof appRouter;
