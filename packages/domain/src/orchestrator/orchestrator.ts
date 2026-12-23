import { ResultAsync, errAsync, okAsync } from "neverthrow";

type Action =
  | {
      action: "start";
      phase: "execute" | "rollback";
      name: string;
      timestamp: number;
    }
  | {
      action: "end";
      phase: "execute" | "rollback";
      name: string;
      timestamp: number;
      status: "success" | "failure";
      attempts: number;
    };

type Rollback<Err, Ctx extends Record<string, unknown>> = (
  ctx: Ctx,
  cause: Err,
) => ResultAsync<unknown, Err>;

type SingleStep<Err, Ctx extends Record<string, unknown>> = {
  name: string;
  execute: (ctx: Ctx) => ResultAsync<unknown, Err>;
  rollback?: Rollback<Err, Ctx>;
  options?: Partial<Options<Err>>;
  parallel?: boolean;
};

type EachStep<Err, Ctx extends Record<string, unknown>> = {
  name: string;
  execute: (ctx: Ctx, item: unknown) => ResultAsync<unknown, Err>;
  rollback?: Rollback<Err, Ctx>;
  forEach: (ctx: Ctx) => Array<unknown>;
  options?: Partial<Options<Err>>;
  parallel?: boolean;
};

type FullStep<Err, Ctx extends Record<string, unknown>> = SingleStep<Err, Ctx> | EachStep<Err, Ctx>;

type StepResult<Err> = { ok: true; name: string; value: unknown } | { ok: false; error: Err };

type RollbackEntry<Err, Ctx extends Record<string, unknown>> = {
  name: string;
  rollback: Rollback<Err, Ctx>;
  options: Options<Err>;
};

type RunStepParams<Err, Ctx extends Record<string, unknown>> = {
  execute: (ctx: Ctx) => ResultAsync<unknown, Err>;
  step: FullStep<Err, Ctx>;
  accResolved: Ctx;
  rollbacks: Array<RollbackEntry<Err, Ctx>>;
  options: Options<Err>;
};

function isEachStep<Err, Ctx extends Record<string, unknown>>(
  step: FullStep<Err, Ctx>,
): step is EachStep<Err, Ctx> {
  return "forEach" in step;
}

function groupSteps<Err, Ctx extends Record<string, unknown>>(
  steps: Array<FullStep<Err, Ctx>>,
): Array<Array<FullStep<Err, Ctx>>> {
  const groups: Array<Array<FullStep<Err, Ctx>>> = [];
  let i = 0;
  while (i < steps.length) {
    const current = steps[i];
    if (!current) break;
    if (!current.parallel) {
      groups.push([current]);
      i++;
      continue;
    }
    const group: Array<FullStep<Err, Ctx>> = [];
    while (i < steps.length) {
      const next = steps[i];
      if (!next || !next.parallel) break;
      group.push(next);
      i++;
    }
    groups.push(group);
  }
  return groups;
}

type Options<Err> = {
  retries: number;
  backoffMs: number | ((attemptIndex: number) => number);
  shouldRetry: (error: Err, attemptIndex: number) => boolean;
  onAction?: (action: Action) => void;
};

const timerApi = globalThis as unknown as {
  setTimeout: (callback: () => void, ms: number) => unknown;
};

function sleep(ms: number): ResultAsync<void, never> {
  if (!ms || ms <= 0) return okAsync(undefined);
  return ResultAsync.fromPromise(new Promise<void>((r) => timerApi.setTimeout(r, ms)), () => {
    throw new Error("sleep failed");
  });
}

/**
 * Runs `thunk` again while it fails and `shouldRetry` agrees, up to `retries` times, waiting
 * `backoffMs` before each retry. Returns how many retries it ran next to the value or error.
 */
function retryResultAsync<E, T>(
  thunk: () => ResultAsync<T, E>,
  opts: Options<E>,
): ResultAsync<{ value: T; retries: number }, { error: E; retries: number }> {
  const { retries, backoffMs, shouldRetry } = opts;

  const attempt = (
    i: number,
  ): ResultAsync<{ value: T; retries: number }, { error: E; retries: number }> =>
    thunk()
      .map((value) => ({ value, retries: i }))
      .orElse((error) => {
        if (i >= retries || !shouldRetry(error, i)) {
          return errAsync({ error, retries: i });
        }
        const ms = typeof backoffMs === "function" ? backoffMs(i) : backoffMs;
        return sleep(ms).andThen(() => attempt(i + 1));
      });

  return attempt(0);
}

class Orchestrator<Err, Ctx extends Record<string, unknown> = Record<string, unknown>> {
  private steps: Array<FullStep<Err, Ctx>> = [];
  private options: Options<Err>;

  constructor(options?: Partial<Options<Err>>, steps: Array<FullStep<Err, Ctx>> = []) {
    this.steps = steps;
    this.options = {
      retries: 2,
      backoffMs: 1,
      shouldRetry: () => true,
      ...options,
    };
  }

  step<Name extends string, Out>(newStep: {
    name: Name;
    execute: (ctx: Ctx) => ResultAsync<Out, Err>;
    rollback?: Rollback<Err, Ctx & Record<Name, Out>>;
    options?: Partial<Options<Err>>;
    parallel?: boolean;
  }): Orchestrator<Err, Ctx & Record<Name, Out>> {
    return new Orchestrator<Err, Ctx & Record<Name, Out>>(
      this.options,
      this.steps.concat([newStep as FullStep<Err, Ctx>]),
    );
  }

  stepEach<Each, Name extends string, Out>(newStep: {
    name: Name;
    execute: (ctx: Ctx, item: Each) => ResultAsync<Out, Err>;
    rollback?: Rollback<Err, Ctx & Record<Name, Array<Out>>>;
    forEach: (ctx: Ctx) => Array<Each>;
    options?: Partial<Options<Err>>;
    parallel?: boolean;
  }): Orchestrator<Err, Ctx & Record<Name, Array<Out>>> {
    return new Orchestrator<Err, Ctx & Record<Name, Array<Out>>>(
      this.options,
      this.steps.concat([newStep as FullStep<Err, Ctx>]),
    );
  }

  private resolveOptions(stepOptions?: Partial<Options<Err>>): Options<Err> {
    return { ...this.options, ...stepOptions };
  }

  private async runOneStep(
    step: FullStep<Err, Ctx>,
    accResolved: Ctx,
    rollbacks: Array<RollbackEntry<Err, Ctx>>,
  ): Promise<StepResult<Err>> {
    if (isEachStep(step)) {
      const stepOptions = this.resolveOptions(step.options);
      const all = await Promise.all(
        step.forEach(accResolved).map((item, index) =>
          this.runStep({
            execute: (ctx: Ctx) => step.execute(ctx, item),
            step: { ...step, name: `${step.name}[${index}]` },
            accResolved,
            rollbacks,
            options: stepOptions,
          }),
        ),
      );
      const error = all.find((r) => r.isErr());
      if (error) return { ok: false, error: error.error.error };
      const values = all.map((r) => (r.isErr() ? undefined : r.value.value));
      return { ok: true, name: step.name, value: values };
    } else {
      const executed = await this.runStep({
        execute: (ctx: Ctx) => step.execute(ctx),
        step,
        accResolved,
        rollbacks,
        options: this.resolveOptions(step.options),
      });
      if (executed.isErr()) return { ok: false, error: executed.error.error };
      return { ok: true, name: step.name, value: executed.value.value };
    }
  }

  run(): ResultAsync<Ctx, Err> {
    const rollbacks: Array<RollbackEntry<Err, Ctx>> = [];
    const groups = groupSteps(this.steps);

    const ctx = groups.reduce(
      async (acc: Promise<Ctx>, group: Array<FullStep<Err, Ctx>>) => {
        const accResolved = await acc;
        const results = await Promise.all(
          group.map((step) => this.runOneStep(step, accResolved, rollbacks)),
        );

        const failure = results.find((r) => !r.ok);
        if (failure && !failure.ok) {
          const partialCtx = results.reduce(
            (ctx, r) => (r.ok ? { ...ctx, [r.name]: r.value } : ctx),
            accResolved,
          );
          await this.executeRollbacks(rollbacks, partialCtx, failure.error);
          throw failure.error;
        }

        return results.reduce(
          (ctx, result) => (result.ok ? { ...ctx, [result.name]: result.value } : ctx),
          accResolved,
        );
      },
      Promise.resolve({} as Ctx),
    );

    return ResultAsync.fromPromise(ctx, (e) => e as Err);
  }

  preRun(): ResultAsync<Orchestrator<Err, Ctx>, Err> {
    return this.run().map((resolved) => {
      const settled = this.steps.map(({ name }): FullStep<Err, Ctx> => ({
        name,
        execute: () => okAsync(resolved[name]),
        options: { onAction: undefined },
      }));
      return new Orchestrator<Err, Ctx>(this.options, settled);
    });
  }

  private async executeRollbacks(
    rollbacks: Array<RollbackEntry<Err, Ctx>>,
    accResolved: Ctx,
    err: Err,
  ) {
    for (let i = rollbacks.length - 1; i >= 0; i--) {
      const entry = rollbacks[i];
      if (!entry) continue;
      const { name, rollback, options } = entry;
      options.onAction?.({
        action: "start",
        phase: "rollback",
        name,
        timestamp: Date.now(),
      });
      const roll = await retryResultAsync(() => rollback(accResolved, err), options);
      options.onAction?.({
        action: "end",
        phase: "rollback",
        name,
        timestamp: Date.now(),
        status: roll.isErr() ? "failure" : "success",
        attempts: roll.isErr() ? roll.error.retries + 1 : roll.value.retries + 1,
      });
    }
  }

  private async runStep(params: RunStepParams<Err, Ctx>) {
    const { execute, step, accResolved, rollbacks, options } = params;
    options.onAction?.({
      action: "start",
      phase: "execute",
      name: step.name,
      timestamp: Date.now(),
    });
    const executed = await retryResultAsync(() => execute(accResolved), options);
    options.onAction?.({
      action: "end",
      phase: "execute",
      name: step.name,
      timestamp: Date.now(),
      status: executed.isErr() ? "failure" : "success",
      attempts: executed.isErr() ? executed.error.retries + 1 : executed.value.retries + 1,
    });
    if (executed.isErr()) {
      return executed;
    }
    if (step.rollback) {
      rollbacks.push({ name: step.name, rollback: step.rollback, options });
    }
    return executed;
  }
}

export { Orchestrator, retryResultAsync };
