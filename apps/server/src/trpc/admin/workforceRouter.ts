import {
  adminHolidaySummaryInputSchema,
  adminHourBookInputSchema,
  adminWorktimeSummaryInputSchema,
  createAdminWorkerInputSchema,
  deleteAdminWorkerInputSchema,
  listAdminWorkersInputSchema,
  unwrapOrThrowTRPC,
  updateAdminWorkerInputSchema,
} from "@in-and-out/domain";
import {
  getAdminHolidaySummary,
  getAdminHourBook,
  getAdminWorktimeSummary,
} from "../../repositories/adminHr.js";
import {
  createAdminWorker,
  listAdminWorkers,
  softDeleteAdminWorker,
  updateAdminWorker,
} from "../../repositories/adminWorkers.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminWorkersRouter = router({
  list: desktopAdminProcedure.input(listAdminWorkersInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "workersList",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminWorkers(mongodb, input), "Failed to load workers"),
        })
        .run()
        .map(({ workersList }) => workersList),
    );
  }),
  create: desktopAdminProcedure.input(createAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "createdWorker",
          execute: ({ mongodb }) => createAdminWorker(mongodb, input),
        })
        .run()
        .map(({ createdWorker }) => createdWorker),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "updatedWorker",
          execute: ({ mongodb }) => updateAdminWorker(mongodb, input),
        })
        .run()
        .map(({ updatedWorker }) => updatedWorker),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedWorker",
          execute: ({ mongodb }) => softDeleteAdminWorker(mongodb, input.id),
        })
        .run()
        .map(({ deletedWorker }) => deletedWorker),
    );
  }),
});

export const adminHrRouter = router({
  holidaySummary: desktopAdminProcedure
    .input(adminHolidaySummaryInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "holidaySummary",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminHolidaySummary(mongodb, input),
                "Failed to load holiday summary",
              ),
          })
          .run()
          .map(({ holidaySummary }) => holidaySummary),
      );
    }),
  worktimeSummary: desktopAdminProcedure
    .input(adminWorktimeSummaryInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worktimeSummary",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminWorktimeSummary(mongodb, input),
                "Failed to load worktime summary",
              ),
          })
          .run()
          .map(({ worktimeSummary }) => worktimeSummary),
      );
    }),
  hourBook: desktopAdminProcedure.input(adminHourBookInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "hourBook",
          execute: ({ mongodb }) =>
            fromMongoPromise(getAdminHourBook(mongodb, input), "Failed to load hour book"),
        })
        .run()
        .map(({ hourBook }) => hourBook),
    );
  }),
});
