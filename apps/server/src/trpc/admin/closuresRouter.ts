import {
  createCenterClosureInputSchema,
  createWorkerAbsenceInputSchema,
  createWorkerHolidayInputSchema,
  deleteClosureInputSchema,
  deleteWorkerHolidayInputSchema,
  importLegacyWorkerHolidaysInputSchema,
  initializeYearHolidaysInputSchema,
  listAdminClosuresInputSchema,
  listWorkerHolidaysInputSchema,
  unwrapOrThrowTRPC,
  updateHolidayStatusInputSchema,
  updateWorkerHolidayInputSchema,
} from "@in-and-out/domain";
import {
  createCenterClosures,
  createWorkerAbsence,
  deleteAdminClosure,
  listAdminClosures,
  updateHolidayStatus,
} from "../../repositories/adminClosures.js";
import {
  createWorkerHoliday,
  deleteWorkerHoliday,
  importLegacyWorkerHolidays,
  initializeYearHolidays,
  listWorkerHolidays,
  updateWorkerHoliday,
} from "../../repositories/adminWorkerHolidays.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminClosuresRouter = router({
  list: desktopAdminProcedure.input(listAdminClosuresInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "closuresList",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminClosures(mongodb, input), "Failed to load closures"),
        })
        .run()
        .map(({ closuresList }) => closuresList),
    );
  }),
  createCenter: desktopAdminProcedure
    .input(createCenterClosureInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createdClosures",
            execute: ({ mongodb }) => createCenterClosures(mongodb, input),
          })
          .run()
          .map(({ createdClosures }) => createdClosures),
      );
    }),
  createWorkerAbsence: desktopAdminProcedure
    .input(createWorkerAbsenceInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createdAbsence",
            execute: ({ mongodb }) => createWorkerAbsence(mongodb, input),
          })
          .run()
          .map(({ createdAbsence }) => createdAbsence),
      );
    }),
  updateStatus: desktopAdminProcedure
    .input(updateHolidayStatusInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updatedClosure",
            execute: ({ mongodb }) => updateHolidayStatus(mongodb, input, { mailer: ctx.mailer }),
          })
          .run()
          .map(({ updatedClosure }) => updatedClosure),
      );
    }),
  delete: desktopAdminProcedure.input(deleteClosureInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedClosure",
          execute: ({ mongodb }) => deleteAdminClosure(mongodb, input.id),
        })
        .run()
        .map(({ deletedClosure }) => deletedClosure),
    );
  }),
});

export const adminWorkerHolidaysRouter = router({
  list: desktopAdminProcedure.input(listWorkerHolidaysInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "workerHolidaysList",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              listWorkerHolidays(mongodb, input),
              "Failed to load worker holiday entries",
            ),
        })
        .run()
        .map(({ workerHolidaysList }) => workerHolidaysList),
    );
  }),
  create: desktopAdminProcedure.input(createWorkerHolidayInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "createdWorkerHolidays",
          execute: ({ mongodb, desktopUser }) =>
            createWorkerHoliday(mongodb, input, { createdBy: desktopUser.id }),
        })
        .run()
        .map(({ createdWorkerHolidays }) => createdWorkerHolidays),
    );
  }),
  update: desktopAdminProcedure.input(updateWorkerHolidayInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "updatedWorkerHoliday",
          execute: ({ mongodb }) => updateWorkerHoliday(mongodb, input),
        })
        .run()
        .map(({ updatedWorkerHoliday }) => updatedWorkerHoliday),
    );
  }),
  delete: desktopAdminProcedure.input(deleteWorkerHolidayInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedWorkerHoliday",
          execute: ({ mongodb }) => deleteWorkerHoliday(mongodb, input.id),
        })
        .run()
        .map(({ deletedWorkerHoliday }) => deletedWorkerHoliday),
    );
  }),
  importLegacy: desktopAdminProcedure
    .input(importLegacyWorkerHolidaysInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "importedLegacy",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                importLegacyWorkerHolidays(mongodb, {
                  year: input.year,
                  createdBy: desktopUser.id,
                }),
                "Failed to import legacy worker holidays",
              ),
          })
          .run()
          .map(({ importedLegacy }) => importedLegacy),
      );
    }),
  initializeYear: desktopAdminProcedure
    .input(initializeYearHolidaysInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "initializedYear",
            execute: ({ mongodb, desktopUser }) =>
              initializeYearHolidays(mongodb, input, { createdBy: desktopUser.id }),
          })
          .run()
          .map(({ initializedYear }) => initializedYear),
      );
    }),
});
