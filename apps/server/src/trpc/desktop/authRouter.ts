import {
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  extractClientIp,
  unwrapOrThrowTRPC,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import {
  isHttpsRequest,
  resolveCookieDomain,
  serializeClearDesktopSessionCookie,
  serializeDesktopSessionCookie,
} from "../../auth/desktopSessionCookie.js";
import { createDesktopSessionTokenService } from "../../auth/desktopSessionToken.js";
import {
  listDesktopAdminUsers,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  revokeDesktopSession,
  verifyDesktopOtp,
} from "../../repositories/desktopAuth.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopStaffProcedure, publicProcedure, router } from "../trpc.js";

export const desktopAuthRouter = router({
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
        .map(({ logout }) => {
          ctx.resHeaders?.append(
            "set-cookie",
            serializeClearDesktopSessionCookie(ctx.desktopSession.kind, {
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
              ip: extractClientIp(ctx.headers, ""),
              userAgent: ctx.headers.get("user-agent") ?? undefined,
            }),
        })
        .run()
        .map(({ otpVerify }) => {
          ctx.resHeaders?.append(
            "set-cookie",
            serializeDesktopSessionCookie(otpVerify.user.kind, otpVerify.token, {
              secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
              domain: resolveCookieDomain(),
            }),
          );
          return otpVerify;
        }),
    );
  }),
});
