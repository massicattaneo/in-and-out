import {
  apiError,
  desktopCashCreateInputSchema,
  desktopCashDayInputSchema,
  desktopCashDeleteInputSchema,
  desktopCashDepositInputSchema,
  desktopCashUpdateInputSchema,
  desktopClientCreateInputSchema,
  desktopClientDetailInputSchema,
  desktopClientUpdateInputSchema,
  desktopClientsPageInputSchema,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  unwrapOrThrowTRPC,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import {
  buildDesktopCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../repositories/centers.js";
import {
  listDesktopAdminUsers,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  resolveDesktopAllowedCenters,
  revokeDesktopSession,
  verifyDesktopOtp,
} from "../repositories/desktopAuth.js";
import {
  createDesktopCashDeposit,
  createDesktopCashEntry,
  deleteDesktopCashEntry,
  fetchDesktopCashDay,
  updateDesktopCashEntry,
} from "../repositories/desktopCash.js";
import {
  createDesktopClient,
  fetchDesktopClientById,
  fetchDesktopClientsPage,
  fetchDesktopTodayBookings,
  updateDesktopClient,
} from "../repositories/desktopClients.js";
import { buildDesktopWorkers, fetchActiveWorkers } from "../repositories/workers.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopCenterProcedure, desktopStaffProcedure, publicProcedure, router } from "./trpc.js";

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
                resolveActiveDesktopSessionUser(mongodb, desktopSession, {
                  webmasterEmail: ctx.webmasterEmail,
                }),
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
    logout: desktopStaffProcedure.mutation(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "logout",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSession(mongodb, ctx.desktopSession.sid).then(() => ({
                  loggedOut: true as const,
                })),
                "Failed to revoke desktop session",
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
  clients: router({
    list: desktopStaffProcedure
      .input(desktopClientsPageInputSchema.optional())
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientsPage",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  fetchDesktopClientsPage(mongodb, {
                    offset: input?.offset,
                    limit: input?.limit,
                    search: input?.search,
                  }),
                  "Failed to load clients",
                ),
            })
            .run()
            .map(({ clientsPage }) => clientsPage),
        );
      }),
    byId: desktopStaffProcedure.input(desktopClientDetailInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientDetail",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchDesktopClientById(mongodb, input.id),
                "Failed to load client details",
              ).andThen((client) =>
                client
                  ? okAsync(client)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Cliente no encontrado",
                        service: "desktop-clients",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ clientDetail }) => clientDetail),
      );
    }),
    create: desktopStaffProcedure
      .input(desktopClientCreateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createClient",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopClient(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createClient }) => createClient),
        );
      }),
    update: desktopStaffProcedure
      .input(desktopClientUpdateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updateClient",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  updateDesktopClient(mongodb, input),
                  "Failed to update client details",
                ).andThen((client) =>
                  client
                    ? okAsync(client)
                    : errAsync(
                        apiError({
                          code: "NOT_FOUND",
                          message: "Cliente no encontrado",
                          service: "desktop-clients",
                        }),
                      ),
                ),
            })
            .run()
            .map(({ updateClient }) => updateClient),
        );
      }),
  }),
  bookings: router({
    today: desktopStaffProcedure.query(({ ctx }) => {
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
  }),
  cash: router({
    day: desktopCenterProcedure.input(desktopCashDayInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cashDay",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                fetchDesktopCashDay(mongodb, desktopUser, input.date),
                "Failed to load cash movements",
              ),
          })
          .run()
          .map(({ cashDay }) => cashDay),
      );
    }),
    create: desktopCenterProcedure
      .input(desktopCashCreateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createCash",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopCashEntry(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createCash }) => createCash),
        );
      }),
    createDeposit: desktopCenterProcedure
      .input(desktopCashDepositInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createDeposit",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopCashDeposit(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createDeposit }) => createDeposit),
        );
      }),
    update: desktopCenterProcedure
      .input(desktopCashUpdateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updateCash",
              execute: ({ mongodb, desktopUser }) =>
                updateDesktopCashEntry(mongodb, desktopUser, input),
            })
            .run()
            .map(({ updateCash }) => updateCash),
        );
      }),
    delete: desktopCenterProcedure
      .input(desktopCashDeleteInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleteCash",
              execute: ({ mongodb, desktopUser }) =>
                deleteDesktopCashEntry(mongodb, desktopUser, input.id),
            })
            .run()
            .map(({ deleteCash }) => deleteCash),
        );
      }),
  }),
});

export type DesktopRouter = typeof desktopRouter;
