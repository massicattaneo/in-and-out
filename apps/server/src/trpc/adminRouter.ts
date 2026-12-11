import {
  apiError,
  createAdminWorkerInputSchema,
  createCenterClosureInputSchema,
  deleteAdminWorkerInputSchema,
  deleteClosureInputSchema,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  listAdminClosuresInputSchema,
  listAdminWorkersInputSchema,
  unwrapOrThrowTRPC,
  updateAdminWorkerInputSchema,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync } from "neverthrow";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import {
  createCenterClosures,
  deleteAdminClosure,
  listAdminClosures,
} from "../repositories/adminClosures.js";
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
});

export type AdminRouter = typeof adminRouter;
