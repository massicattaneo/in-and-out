import { initTRPC } from "@trpc/server";
import type { Db } from "mongodb";
import type { AuthInstance } from "../auth/auth.js";
import { apiError, getTrpcLoggerMiddleware, unwrapOrThrowTRPC } from "@in-and-out/domain";
import pino from "pino";
import { errAsync, okAsync } from "neverthrow";
export interface TrpcContext {
  headers: Headers;
  session: Awaited<ReturnType<AuthInstance["api"]["getSession"]>> | null;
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
