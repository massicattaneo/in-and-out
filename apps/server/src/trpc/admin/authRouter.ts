import {
  apiError,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  extractClientIp,
  listAdminDesktopSessionsInputSchema,
  revokeAdminDesktopSessionInputSchema,
  revokeBulkAdminDesktopSessionsInputSchema,
  unwrapOrThrowTRPC,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync } from "neverthrow";
import {
  isHttpsRequest,
  resolveCookieDomain,
  serializeClearDesktopSessionCookie,
  serializeDesktopSessionCookie,
} from "../../auth/desktopSessionCookie.js";
import { createDesktopSessionTokenService } from "../../auth/desktopSessionToken.js";
import {
  findDesktopAdminUserById,
  listDesktopAdminUsers,
  listDesktopSessions,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  revokeDesktopSession,
  revokeDesktopSessionsBulk,
  verifyDesktopOtp,
} from "../../repositories/desktopAuth.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, publicProcedure, router } from "../trpc.js";

export const adminAuthRouter = router({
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
        .map(({ logout }) => {
          ctx.resHeaders?.append(
            "set-cookie",
            serializeClearDesktopSessionCookie("admin", {
              secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
              domain: resolveCookieDomain(),
            }),
          );
          return logout;
        }),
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
                ip: extractClientIp(ctx.headers, ""),
                userAgent: ctx.headers.get("user-agent") ?? undefined,
              });
            }),
        })
        .run()
        .map(({ otpVerify }) => {
          ctx.resHeaders?.append(
            "set-cookie",
            serializeDesktopSessionCookie("admin", otpVerify.token, {
              secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
              domain: resolveCookieDomain(),
            }),
          );
          return otpVerify;
        }),
    );
  }),
});

export const adminSessionsRouter = router({
  list: desktopAdminProcedure.input(listAdminDesktopSessionsInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "sessionsList",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              listDesktopSessions(mongodb, {
                currentSid: ctx.desktopSession?.sid ?? null,
                status: input?.status ?? "active",
                kind: input?.kind,
                webmasterEmail: ctx.webmasterEmail,
              }),
              "Failed to load desktop sessions",
            ),
        })
        .run()
        .map(({ sessionsList }) => sessionsList),
    );
  }),
  revoke: desktopAdminProcedure
    .input(revokeAdminDesktopSessionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "revokeSession",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSession(mongodb, input.sid),
                "Failed to revoke session",
              ),
          })
          .run()
          .map(() => ({ revoked: true as const })),
      );
    }),
  revokeBulk: desktopAdminProcedure
    .input(revokeBulkAdminDesktopSessionsInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "revokeBulk",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSessionsBulk(mongodb, {
                  userId: input.userId,
                  kind: input.kind,
                  exceptSid: input.exceptCurrent ? (ctx.desktopSession?.sid ?? null) : null,
                }),
                "Failed to revoke sessions",
              ),
          })
          .run()
          .map(({ revokeBulk }) => ({ revokedCount: revokeBulk })),
      );
    }),
});
