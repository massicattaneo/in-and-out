import {
  apiError,
  CENTER_STAFF_ROLES,
  getTrpcLoggerMiddleware,
  unwrapOrThrowTRPC,
  type AuthProviders,
  type DesktopActorKind,
  type UserRole,
} from "@in-and-out/domain";
import { initTRPC } from "@trpc/server";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { Db } from "mongodb";
import pino from "pino";
import type { AuthInstance } from "../auth/auth.js";
import type {
  DesktopSessionPayload,
  DesktopSessionTokenService,
} from "../auth/desktopSessionToken.js";
import type { AuthMailer } from "../auth/mailer.js";
import type { EmailInvoicesEnvConfig } from "../config/env.js";
import type { FtpBackupConfig } from "../jobs/mongoFtpBackup.js";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import type { BillTokenService } from "../pdf/billToken.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import type { SabadellClient } from "../payments/sabadell.js";
import type { BrevoConfig } from "../repositories/adminNewsletters.js";
import { resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";

export interface TrpcContext {
  headers: Headers;
  resHeaders?: Headers;
  requestUrl?: string;
  session: Awaited<ReturnType<AuthInstance["api"]["getSession"]>> | null;
  desktopSession?: DesktopSessionPayload | null;
  authProviders?: AuthProviders;
  db: Db | null;
  mailer?: AuthMailer;
  invoiceRequestMailer?: AuthMailer;
  sabadell?: SabadellClient;
  newsletterTokens?: NewsletterTokenService;
  orderReceiptTokens?: OrderReceiptTokenService;
  billTokens?: BillTokenService;
  desktopSessionTokens?: DesktopSessionTokenService;
  authSecret?: string;
  webmasterEmail?: string;
  isProduction?: boolean;
  webOrigin?: string;
  apiOrigin?: string;
  emailInvoices?: EmailInvoicesEnvConfig;
  brevo?: BrevoConfig;
  newsletterDailyLimit?: number;
  ftpBackup?: FtpBackupConfig;
  requestId: string;
  logger: ReturnType<typeof pino>;
}

const t = initTRPC.context<TrpcContext>().create();

export const router = t.router;
export const publicProcedure = t.procedure
  .use(getTrpcLoggerMiddleware(t))
  .use(async ({ next, ...opts }) => {
    const preStep = opts.ctx.orchestrator.step({
      name: "mongodb",
      options: { retries: 0 },
      execute: () => {
        if (!opts.ctx.db) {
          return errAsync(
            apiError({
              message: "Database connection unavailable",
              code: "INTERNAL_SERVER_ERROR",
              service: "Database",
            }),
          );
        }
        return okAsync(opts.ctx.db);
      },
    });
    const orchestrator = await unwrapOrThrowTRPC(preStep.preRun());
    return next({ ...opts, ctx: { ...opts.ctx, orchestrator } });
  });

/** Requires an authenticated Better Auth session and resolves `customer` in the orchestrator context via `preRun`. */
export const protectedProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const preStep = ctx.orchestrator.step({
    name: "customer",
    options: { retries: 0 },
    execute: ({ mongodb }) => {
      const sessionUser = ctx.session?.user;
      if (!sessionUser) {
        return errAsync(
          apiError({
            code: "UNAUTHORIZED",
            message: "Authentication required",
            service: "auth",
          }),
        );
      }

      return ResultAsync.fromPromise(resolveAuthenticatedCustomer(mongodb, sessionUser), (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to resolve authenticated customer",
          service: "mongodb",
          originalError: error,
        }),
      );
    },
  });

  const orchestrator = await unwrapOrThrowTRPC(preStep.preRun());
  return next({
    ctx: {
      ...ctx,
      session: ctx.session!,
      orchestrator,
    },
  });
});

/** Restricts access to sessions holding one of the allowed platform roles. */
export function roleProcedure(allowedRoles: readonly UserRole[]) {
  return protectedProcedure.use(async ({ ctx, next }) => {
    const preStep = ctx.orchestrator.step({
      name: "roleGuard",
      options: { retries: 0 },
      execute: ({ customer }) => {
        if (!allowedRoles.includes(customer.role)) {
          return errAsync(
            apiError({
              code: "FORBIDDEN",
              message: "Insufficient permissions",
              service: "auth",
            }),
          );
        }
        return okAsync(customer.role);
      },
    });

    const orchestrator = await unwrapOrThrowTRPC(preStep.preRun());
    return next({
      ctx: {
        ...ctx,
        orchestrator,
      },
    });
  });
}

/** Restricts access to authenticated beauty center staff (`worker` or `admin`). */
export const staffProcedure = roleProcedure(CENTER_STAFF_ROLES);

/** Restricts access to beauty center administrators (`admin`). */
export const adminProcedure = roleProcedure(["admin"]);

/** Restricts access to authenticated desktop OTP sessions, optionally filtered by actor kind (`admin`, `center`, `worker`). */
export function desktopActorProcedure(allowedKinds?: readonly DesktopActorKind[]) {
  return publicProcedure.use(async ({ ctx, next }) => {
    const preStep = ctx.orchestrator.step({
      name: "desktopUser",
      options: { retries: 0 },
      execute: ({ mongodb }) => {
        const desktopSession = ctx.desktopSession;
        if (!desktopSession) {
          return errAsync(
            apiError({
              code: "UNAUTHORIZED",
              message: "Desktop authentication required",
              service: "desktop-auth",
            }),
          );
        }

        if (allowedKinds && !allowedKinds.includes(desktopSession.kind)) {
          return errAsync(
            apiError({
              code: "FORBIDDEN",
              message: "Insufficient desktop permissions",
              service: "desktop-auth",
            }),
          );
        }

        return ResultAsync.fromPromise(
          resolveActiveDesktopSessionUser(mongodb, desktopSession, {
            webmasterEmail: ctx.webmasterEmail,
          }),
          (error) =>
            apiError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Failed to resolve desktop user",
              service: "mongodb",
              originalError: error,
            }),
        ).andThen((desktopUser) =>
          desktopUser
            ? okAsync(desktopUser)
            : errAsync(
                apiError({
                  code: "UNAUTHORIZED",
                  message: "Desktop session expired or revoked",
                  service: "desktop-auth",
                }),
              ),
        );
      },
    });

    const orchestrator = await unwrapOrThrowTRPC(preStep.preRun());
    return next({
      ctx: {
        ...ctx,
        desktopSession: ctx.desktopSession!,
        orchestrator,
      },
    });
  });
}

/** Restricts access to any authenticated desktop OTP session (`admin`, `center`, or `worker`). */
export const desktopStaffProcedure = desktopActorProcedure();

/** Restricts access to desktop center terminal and admin accounts (`center` or `admin`). */
export const desktopCenterProcedure = desktopActorProcedure(["center", "admin"]);

/** Restricts access to desktop super-admin accounts (`admin`). */
export const desktopAdminProcedure = desktopActorProcedure(["admin"]);

/** Restricts access to desktop worker accounts (`worker`). */
export const desktopWorkerProcedure = desktopActorProcedure(["worker"]);
