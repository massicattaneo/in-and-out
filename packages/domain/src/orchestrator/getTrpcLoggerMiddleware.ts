import { ZodError } from "zod";
import { TRPCError, type TRPCRootObject, type TRPCRuntimeConfigOptions } from "@trpc/server";
import { Orchestrator } from "./orchestrator.js";
import type { getPinoLogger } from "./getPinoLogger.js";

export type ApiError = {
  message: string;
  code: TRPCError["code"];
  service: string;
  meta?: Record<string, string | number | boolean>;
  originalError?: unknown;
};

function isApiError(error: unknown): error is ApiError {
  return typeof error === "object" && error !== null && "service" in error && "code" in error;
}

function apiError(err: ApiError): ApiError {
  return err;
}

const shouldRetryError = (code: ApiError["code"]) =>
  [
    "INTERNAL_SERVER_ERROR",
    "BAD_GATEWAY",
    "SERVICE_UNAVAILABLE",
    "GATEWAY_TIMEOUT",
    "TIMEOUT",
    "TOO_MANY_REQUESTS",
  ].includes(code);

type CommonContext = {
  requestId: string;
  logger: ReturnType<typeof getPinoLogger>;
};

type LogError = {
  userId?: string;
  requestId?: string;
  path?: string;
  code?: TRPCError["code"];
  cause?: unknown;
  message?: string;
  httpStatus?: number;
};

function formatLogError(props: LogError) {
  const err = isApiError(props.cause) ? props.cause : null;
  const zodIssues = props.cause instanceof ZodError ? props.cause.issues : undefined;
  return {
    userId: props.userId,
    requestId: props.requestId,
    path: props.path,
    code: props?.code,
    service: err?.service,
    msg: props?.message,
    status: props?.httpStatus,
    meta: err?.meta,
    originalMessage: err?.originalError,
    zodIssues,
  };
}

function getTrpcLoggerMiddleware<
  Error extends ApiError,
  Ctx extends CommonContext,
  TMeta extends object,
  TOptions extends TRPCRuntimeConfigOptions<Ctx, TMeta>,
>(trpcServer: TRPCRootObject<Ctx, TMeta, TOptions>) {
  return trpcServer.middleware(async ({ next, ...opts }) => {
    const start = Date.now();
    const stats: Array<{ label: string; durationMs: number; status: string; attempts: number }> =
      [];
    const orchestrator = new Orchestrator<Error>({
      retries: 0,
      backoffMs: (index) => (index + 1) * 250,
      shouldRetry: (error) => {
        const doRetry = shouldRetryError(error.code);
        return doRetry;
      },
      onAction: (event) => {
        const memo = stats.find((stat) => stat.label === `${event.phase}::${event.name}`);
        if (memo && event.action === "end") {
          Object.assign(memo, {
            durationMs: Date.now() - memo.durationMs,
            status: event.status,
            attempts: event.attempts,
          });
        } else {
          stats.push({
            label: `${event.phase}::${event.name}`,
            durationMs: event.timestamp,
            status: "in-progress",
            attempts: 0,
          });
        }
      },
    });
    const res = await next({ ...opts, ctx: { ...opts.ctx, orchestrator } });
    const steps = stats.map(
      (stat) => `${stat.label}=${stat.durationMs}ms(${stat.status}, attempts=${stat.attempts})`,
    );

    if (res.ok) {
      opts.ctx.logger.info({
        requestId: opts.ctx.requestId,
        path: opts.path,
        input: await opts.getRawInput(),
        start: new Date(start).toISOString(),
        totalDurationMs: Date.now() - start,
        steps,
      });
    } else {
      if ("error" in res) {
        opts.ctx.logger.error({
          ...formatLogError({
            requestId: opts.ctx.requestId,
            path: opts.path,
            code: res.error.code,
            message: res.error.message,
            cause: res.error.cause,
          }),
          input: await opts.getRawInput(),
          start: new Date(start).toISOString(),
          totalDurationMs: Date.now() - start,
          steps,
        });
      }
    }

    return res;
  });
}

export { getTrpcLoggerMiddleware, apiError };
