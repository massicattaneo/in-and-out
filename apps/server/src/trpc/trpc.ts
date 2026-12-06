import {
  apiError,
  getTrpcLoggerMiddleware,
  unwrapOrThrowTRPC,
  type AuthProviders,
  type UserRole,
} from "@in-and-out/domain";
import { initTRPC, TRPCError } from "@trpc/server";
import { errAsync, okAsync } from "neverthrow";
import type { Db } from "mongodb";
import pino from "pino";
import type { AuthInstance } from "../auth/auth.js";
import { resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";

export interface TrpcContext {
  headers: Headers;
  session: Awaited<ReturnType<AuthInstance["api"]["getSession"]>> | null;
  authProviders?: AuthProviders;
  db: Db | null;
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

/** Requires an authenticated Better Auth session and resolves the customer profile. */
export const protectedProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const sessionUser = ctx.session?.user;
  if (!sessionUser || !ctx.db) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Authentication required",
      cause: apiError({
        code: "UNAUTHORIZED",
        message: "Authentication required",
        service: "auth",
      }),
    });
  }

  const customer = await resolveAuthenticatedCustomer(ctx.db, sessionUser);
  return next({
    ctx: {
      ...ctx,
      session: ctx.session,
      customer,
    },
  });
});

/** Restricts access to sessions holding one of the allowed platform roles. */
export function roleProcedure(allowedRoles: readonly UserRole[]) {
  return protectedProcedure.use(async ({ ctx, next }) => {
    if (!allowedRoles.includes(ctx.customer.role)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Insufficient permissions",
        cause: apiError({
          code: "FORBIDDEN",
          message: "Insufficient permissions",
          service: "auth",
        }),
      });
    }
    return next({ ctx });
  });
}
