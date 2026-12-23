import { unwrapOrThrowTRPC } from "@in-and-out/domain";
import {
  buildDesktopCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../../repositories/centers.js";
import { buildDesktopWorkers, fetchActiveWorkers } from "../../repositories/workers.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopCenterProcedure, router } from "../trpc.js";

export const desktopCentersRouter = router({
  list: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "centers",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActivePhysicalCenters(mongodb), "Failed to load beauty centers"),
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
        .step({
          name: "closures",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchStudioClosures(mongodb), "Failed to load studio closures"),
        })
        .run()
        .map(({ centers, weeklyHours, closures }) =>
          buildDesktopCenters(centers, weeklyHours, closures),
        ),
    );
  }),
});

export const desktopWorkersRouter = router({
  list: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "workers",
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveWorkers(mongodb), "Failed to load center workers"),
        })
        .run()
        .map(({ workers }) => buildDesktopWorkers(workers)),
    );
  }),
});
