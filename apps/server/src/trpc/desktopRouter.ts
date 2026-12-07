import {
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  unwrapOrThrowTRPC,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import {
  buildDesktopCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../repositories/centers.js";
import {
  findDesktopAdminUserById,
  listDesktopAdminUsers,
  requestDesktopOtp,
  verifyDesktopOtp,
} from "../repositories/desktopAuth.js";
import { buildDesktopWorkers, fetchActiveWorkers } from "../repositories/workers.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopStaffProcedure, publicProcedure, router } from "./trpc.js";

/**
 * Separate tRPC router dedicated to the beauty center desktop application (`apps/desktop`).
 * Mounted independently at `/trpc-desktop` with OTP-only staff authentication mirroring legacy `serverInfo.ts`.
 */
export const desktopRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-desktop",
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
                "Failed to load desktop accounts",
              ),
          })
          .run()
          .map(({ accounts }) => accounts),
      );
    }),
    me: publicProcedure.query(({ ctx }): Promise<DesktopAuthMeResponse> => {
      const desktopSession = ctx.desktopSession;
      if (!desktopSession) {
        return Promise.resolve({
          authenticated: false,
          user: null,
        });
      }

      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "desktopUser",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDesktopAdminUserById(mongodb, desktopSession.userId, ctx.webmasterEmail),
                "Failed to resolve desktop user",
              ),
          })
          .run()
          .map(({ desktopUser }) => ({
            authenticated: Boolean(desktopUser),
            user: desktopUser,
          })),
      );
    }),
    requestOtp: publicProcedure.input(desktopRequestOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "otpRequest",
            execute: ({ mongodb }) =>
              requestDesktopOtp(mongodb, input.userId, {
                mailer: ctx.mailer,
                webmasterEmail: ctx.webmasterEmail,
                isProduction: ctx.isProduction,
                otpSecret: ctx.authSecret,
              }),
          })
          .run()
          .map(({ otpRequest }) => otpRequest),
      );
    }),
    verifyOtp: publicProcedure.input(desktopVerifyOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "otpVerify",
            execute: ({ mongodb }) =>
              verifyDesktopOtp(mongodb, input, {
                tokenService:
                  ctx.desktopSessionTokens ?? createDesktopSessionTokenService(ctx.authSecret),
                webmasterEmail: ctx.webmasterEmail,
                otpSecret: ctx.authSecret,
              }),
          })
          .run()
          .map(({ otpVerify }) => otpVerify),
      );
    }),
  }),
  centers: router({
    list: desktopStaffProcedure.query(({ ctx }) => {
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
  }),
  workers: router({
    list: desktopStaffProcedure.query(({ ctx }) => {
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
  }),
});

export type DesktopRouter = typeof desktopRouter;
