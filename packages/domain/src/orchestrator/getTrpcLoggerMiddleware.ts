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

function formatOriginalError(error: unknown): unknown {
  if (error instanceof Error) {
    return error.message;
  }
  return error;
}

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
    originalMessage: formatOriginalError(err?.originalError),
    zodIssues,
  };
}

type StepTiming = {
  label: string;
  durationMs: number;
  status: string;
  attempts: number;
};

type ProcedureOutcomeParams = {
  ctx: CommonContext;
  path: string;
  getRawInput: () => Promise<unknown>;
  startMs: number;
  steps: string[];
  res: { ok: true } | { ok: false; error: TRPCError } | { ok: false };
};

function createRequestOrchestrator<Error extends ApiError>(stats: StepTiming[]) {
  return new Orchestrator<Error>({
    retries: 0,
    backoffMs: (index) => (index + 1) * 250,
    shouldRetry: (error) => {
      const doRetry = shouldRetryError(error.code);
      return doRetry;
    },
    onAction: (event) => {
      const label = `${event.phase}::${event.name}`;
      const memo = stats.find((stat) => stat.label === label);
      if (memo && event.action === "end") {
        Object.assign(memo, {
          durationMs: Date.now() - memo.durationMs,
          status: event.status,
          attempts: event.attempts,
        });
      } else {
        stats.push({
          label,
          durationMs: event.timestamp,
          status: "in-progress",
          attempts: 0,
        });
      }
    },
  });
}

function formatStepTimings(stats: StepTiming[]) {
  return stats.map(
    (stat) => `${stat.label}=${stat.durationMs}ms(${stat.status}, attempts=${stat.attempts})`,
  );
}

async function logProcedureOutcome(params: ProcedureOutcomeParams) {
  if (params.res.ok) {
    if (!params.ctx.logger.isLevelEnabled("info")) {
      return;
    }
    params.ctx.logger.info({
      requestId: params.ctx.requestId,
      path: params.path,
      input: await params.getRawInput(),
      start: new Date(params.startMs).toISOString(),
      totalDurationMs: Date.now() - params.startMs,
      steps: params.steps,
    });
    return;
  }

  if ("error" in params.res) {
    params.ctx.logger.error({
      ...formatLogError({
        requestId: params.ctx.requestId,
        path: params.path,
        code: params.res.error.code,
        message: params.res.error.message,
        cause: params.res.error.cause,
      }),
      input: await params.getRawInput(),
      start: new Date(params.startMs).toISOString(),
      totalDurationMs: Date.now() - params.startMs,
      steps: params.steps,
    });
  }
}

function getTrpcLoggerMiddleware<
  Error extends ApiError,
  Ctx extends CommonContext,
  TMeta extends object,
  TOptions extends TRPCRuntimeConfigOptions<Ctx, TMeta>,
>(trpcServer: TRPCRootObject<Ctx, TMeta, TOptions>) {
  return trpcServer.middleware(async ({ next, ...opts }) => {
    const startMs = Date.now();
    const stats: StepTiming[] = [];
    const orchestrator = createRequestOrchestrator<Error>(stats);
    const res = await next({ ...opts, ctx: { ...opts.ctx, orchestrator } });
    const steps = formatStepTimings(stats);

    await logProcedureOutcome({
      ctx: opts.ctx,
      path: opts.path,
      getRawInput: opts.getRawInput,
      startMs,
      steps,
      res,
    });

    return res;
  });
}

export { getTrpcLoggerMiddleware, apiError };
