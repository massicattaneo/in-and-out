import {
  apiError,
  getTrpcLoggerMiddleware,
  unwrapOrThrowTRPC,
  type AuthProviders,
  type UserRole,
} from "@in-and-out/domain";
import { initTRPC } from "@trpc/server";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { Db } from "mongodb";
import pino from "pino";
import type { AuthInstance } from "../auth/auth.js";
import type { AuthMailer } from "../auth/mailer.js";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import type { SabadellClient } from "../payments/sabadell.js";
import { resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";

export interface TrpcContext {
  headers: Headers;
  session: Awaited<ReturnType<AuthInstance["api"]["getSession"]>> | null;
  authProviders?: AuthProviders;
  db: Db | null;
  mailer?: AuthMailer;
  sabadell?: SabadellClient;
  newsletterTokens?: NewsletterTokenService;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin?: string;
  apiOrigin?: string;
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
