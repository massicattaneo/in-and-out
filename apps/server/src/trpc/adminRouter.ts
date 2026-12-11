import {
  adminHolidaySummaryInputSchema,
  adminHourBookInputSchema,
  adminWorktimeSummaryInputSchema,
  apiError,
  createAdminWorkerInputSchema,
  createCenterClosureInputSchema,
  createWorkerAbsenceInputSchema,
  createWorkerHolidayInputSchema,
  deleteAdminWorkerInputSchema,
  deleteClosureInputSchema,
  deleteWorkerHolidayInputSchema,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  importLegacyWorkerHolidaysInputSchema,
  initializeYearHolidaysInputSchema,
  listAdminClosuresInputSchema,
  listAdminWorkersInputSchema,
  listWorkerHolidaysInputSchema,
  unwrapOrThrowTRPC,
  updateAdminCenterInputSchema,
  updateAdminSettingsInputSchema,
  updateAdminWorkerInputSchema,
  updateHolidayStatusInputSchema,
  updateWorkerHolidayInputSchema,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync } from "neverthrow";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { listAdminCenters, updateAdminCenter } from "../repositories/adminCenters.js";
import {
  createCenterClosures,
  createWorkerAbsence,
  deleteAdminClosure,
  listAdminClosures,
  updateHolidayStatus,
} from "../repositories/adminClosures.js";
import {
  getAdminHolidaySummary,
  getAdminHourBook,
  getAdminWorktimeSummary,
} from "../repositories/adminHr.js";
import { getAdminSettings, updateAdminSettings } from "../repositories/adminSettings.js";
import {
  createWorkerHoliday,
  deleteWorkerHoliday,
  importLegacyWorkerHolidays,
  initializeYearHolidays,
  listWorkerHolidays,
  updateWorkerHoliday,
} from "../repositories/adminWorkerHolidays.js";
import {
  createAdminWorker,
  listAdminWorkers,
  softDeleteAdminWorker,
  updateAdminWorker,
} from "../repositories/adminWorkers.js";
import {
  findDesktopAdminUserById,
  listDesktopAdminUsers,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  revokeDesktopSession,
  verifyDesktopOtp,
} from "../repositories/desktopAuth.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopAdminProcedure, publicProcedure, router } from "./trpc.js";

/** Dedicated tRPC router for the admin back-office app (`/trpc-admin`). */
export const adminRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-admin",
  })),
  auth: router({
    accounts: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "accounts",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listDesktopAdminUsers(mongodb, ctx.webmasterEmail),
                "Failed to load admin accounts",
              ),
          })
          .run()
          .map(({ accounts }) => accounts.filter((account) => account.kind === "admin")),
      );
    }),
    me: publicProcedure.query(({ ctx }): Promise<DesktopAuthMeResponse> => {
      const desktopSession = ctx.desktopSession;
      if (!desktopSession || desktopSession.kind !== "admin") {
        return Promise.resolve({
          authenticated: false,
          user: null,
        });
      }

      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "adminUser",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                resolveActiveDesktopSessionUser(mongodb, desktopSession, {
                  webmasterEmail: ctx.webmasterEmail,
                }),
                "Failed to resolve admin user",
              ),
          })
          .run()
          .map(({ adminUser }) => {
            if (!adminUser || adminUser.kind !== "admin") {
              return { authenticated: false, user: null };
            }
            return { authenticated: true, user: adminUser };
          }),
      );
    }),
    logout: desktopAdminProcedure.mutation(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "logout",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSession(mongodb, ctx.desktopSession.sid).then(() => ({
                  loggedOut: true as const,
                })),
                "Failed to revoke admin session",
              ),
          })
          .run()
          .map(({ logout }) => logout),
      );
    }),
    requestOtp: publicProcedure.input(desktopRequestOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "adminAccount",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDesktopAdminUserById(mongodb, input.userId, ctx.webmasterEmail),
                "Failed to verify admin account",
              ).andThen((user) => {
                if (!user || user.kind !== "admin") {
                  return errAsync(
                    apiError({
                      code: "FORBIDDEN",
                      message: "Admin account required",
                      service: "admin-auth",
                    }),
                  );
                }
                return requestDesktopOtp(mongodb, input.userId, {
                  mailer: ctx.mailer,
                  webmasterEmail: ctx.webmasterEmail,
                  isProduction: ctx.isProduction,
                  otpSecret: ctx.authSecret,
                });
              }),
          })
          .run()
          .map(({ adminAccount }) => adminAccount),
      );
    }),
    verifyOtp: publicProcedure.input(desktopVerifyOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "otpVerify",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDesktopAdminUserById(mongodb, input.userId, ctx.webmasterEmail),
                "Failed to verify admin account",
              ).andThen((user) => {
                if (!user || user.kind !== "admin") {
                  return errAsync(
                    apiError({
                      code: "FORBIDDEN",
                      message: "Admin account required",
                      service: "admin-auth",
                    }),
                  );
                }
                return verifyDesktopOtp(mongodb, input, {
                  tokenService:
                    ctx.desktopSessionTokens ?? createDesktopSessionTokenService(ctx.authSecret),
                  webmasterEmail: ctx.webmasterEmail,
                  otpSecret: ctx.authSecret,
                });
              }),
          })
          .run()
          .map(({ otpVerify }) => otpVerify),
      );
    }),
  }),
  closures: router({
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
              execute: ({ mongodb }) =>
                updateHolidayStatus(mongodb, input, { mailer: ctx.mailer }),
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
  }),
  workers: router({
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
    create: desktopAdminProcedure
      .input(createAdminWorkerInputSchema)
      .mutation(({ ctx, input }) => {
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
    update: desktopAdminProcedure
      .input(updateAdminWorkerInputSchema)
      .mutation(({ ctx, input }) => {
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
    delete: desktopAdminProcedure
      .input(deleteAdminWorkerInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  workerHolidays: router({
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
    create: desktopAdminProcedure
      .input(createWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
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
    update: desktopAdminProcedure
      .input(updateWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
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
    delete: desktopAdminProcedure
      .input(deleteWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  hr: router({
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
  }),
  settings: router({
    get: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "settings",
            execute: ({ mongodb }) =>
              fromMongoPromise(getAdminSettings(mongodb), "Failed to load admin settings"),
          })
          .run()
          .map(({ settings }) => settings),
      );
    }),
    update: desktopAdminProcedure
      .input(updateAdminSettingsInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "settings",
              execute: ({ mongodb }) => updateAdminSettings(mongodb, input),
            })
            .run()
            .map(({ settings }) => settings),
        );
      }),
  }),
  centers: router({
    list: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "centers",
            execute: ({ mongodb }) =>
              fromMongoPromise(listAdminCenters(mongodb), "Failed to load centers"),
          })
          .run()
          .map(({ centers }) => centers),
      );
    }),
    update: desktopAdminProcedure
      .input(updateAdminCenterInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "center",
              execute: ({ mongodb }) => updateAdminCenter(mongodb, input),
            })
            .run()
            .map(({ center }) => center),
        );
      }),
  }),
});

export type AdminRouter = typeof adminRouter;
