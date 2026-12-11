import {
  unwrapOrThrowTRPC,
  workerAgendaInputSchema,
  workerCancelHolidayInputSchema,
  workerConfirmWorktimeInputSchema,
  workerHolidayPreviewInputSchema,
  workerHolidaysInputSchema,
  workerRequestHolidayInputSchema,
  workerWorktimeListInputSchema,
} from "@in-and-out/domain";
import {
  cancelWorkerHolidayRequest,
  confirmWorkerWorktime,
  getWorkerAgenda,
  getWorkerHolidays,
  getWorkerHomeSummary,
  listWorkerWorktime,
  previewWorkerHolidayRequest,
  requestWorkerHoliday,
  resolveWorkerByDesktopUserId,
} from "../repositories/workerApp.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopWorkerProcedure, publicProcedure, router } from "./trpc.js";

/** Dedicated tRPC router for the mobile-first worker app (`/trpc-worker`). */
export const workerRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-worker",
  })),
  home: router({
    get: desktopWorkerProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worker",
            execute: ({ mongodb, desktopUser }) =>
              resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
          })
          .step({
            name: "summary",
            execute: ({ mongodb, worker }) =>
              fromMongoPromise(
                getWorkerHomeSummary(mongodb, worker),
                "Failed to load worker home summary",
              ),
          })
          .run()
          .map(({ summary }) => summary),
      );
    }),
  }),
  worktime: router({
    list: desktopWorkerProcedure.input(workerWorktimeListInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worker",
            execute: ({ mongodb, desktopUser }) =>
              resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
          })
          .step({
            name: "worktimes",
            execute: ({ mongodb, worker }) =>
              fromMongoPromise(
                listWorkerWorktime(mongodb, worker, input),
                "Failed to load worker worktime entries",
              ),
          })
          .run()
          .map(({ worktimes }) => worktimes),
      );
    }),
    confirm: desktopWorkerProcedure
      .input(workerConfirmWorktimeInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "worker",
              execute: ({ mongodb, desktopUser }) =>
                resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
            })
            .step({
              name: "confirmed",
              execute: ({ mongodb, worker }) => confirmWorkerWorktime(mongodb, worker, input),
            })
            .run()
            .map(({ confirmed }) => confirmed),
        );
      }),
  }),
  holidays: router({
    get: desktopWorkerProcedure.input(workerHolidaysInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worker",
            execute: ({ mongodb, desktopUser }) =>
              resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
          })
          .step({
            name: "holidays",
            execute: ({ mongodb, worker }) =>
              fromMongoPromise(
                getWorkerHolidays(mongodb, worker, input.year),
                "Failed to load worker holidays",
              ),
          })
          .run()
          .map(({ holidays }) => holidays),
      );
    }),
    preview: desktopWorkerProcedure
      .input(workerHolidayPreviewInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "worker",
              execute: ({ mongodb, desktopUser }) =>
                resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
            })
            .step({
              name: "preview",
              execute: ({ mongodb, worker }) =>
                fromMongoPromise(
                  previewWorkerHolidayRequest(mongodb, worker, input),
                  "Failed to preview holiday request",
                ),
            })
            .run()
            .map(({ preview }) => preview),
        );
      }),
    request: desktopWorkerProcedure
      .input(workerRequestHolidayInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "worker",
              execute: ({ mongodb, desktopUser }) =>
                resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
            })
            .step({
              name: "requested",
              execute: ({ mongodb, worker }) =>
                requestWorkerHoliday(mongodb, worker, input, {
                  mailer: ctx.mailer,
                }),
            })
            .run()
            .map(({ requested }) => requested),
        );
      }),
    cancel: desktopWorkerProcedure
      .input(workerCancelHolidayInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "worker",
              execute: ({ mongodb, desktopUser }) =>
                resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
            })
            .step({
              name: "cancelled",
              execute: ({ mongodb, worker }) =>
                cancelWorkerHolidayRequest(mongodb, worker, input.id),
            })
            .run()
            .map(({ cancelled }) => cancelled),
        );
      }),
  }),
  agenda: router({
    getDay: desktopWorkerProcedure.input(workerAgendaInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worker",
            execute: ({ mongodb, desktopUser }) =>
              resolveWorkerByDesktopUserId(mongodb, desktopUser.id),
          })
          .step({
            name: "agenda",
            execute: ({ mongodb, worker }) =>
              fromMongoPromise(
                getWorkerAgenda(mongodb, worker, input.date),
                "Failed to load worker agenda",
              ),
          })
          .run()
          .map(({ agenda }) => agenda),
      );
    }),
  }),
});

export type WorkerRouter = typeof workerRouter;
