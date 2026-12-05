import { ResultAsync, errAsync, okAsync } from "neverthrow";
import { describe, expect, it, vi } from "vitest";
import { Orchestrator } from "./orchestrator.js";

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    (
      globalThis as unknown as { setTimeout: (cb: () => void, delayMs: number) => unknown }
    ).setTimeout(resolve, ms);
  });

describe("Orchestrator", () => {
  describe("basic execution", () => {
    it("should execute a single step successfully", async () => {
      const orchestrator = new Orchestrator<string>().step({
        name: "step1",
        execute: () => okAsync("result1"),
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step1).toBe("result1");
    });

    it("should execute multiple steps in order", async () => {
      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync("result1") })
        .step({ name: "step2", execute: () => okAsync("result2") })
        .step({ name: "step3", execute: () => okAsync("result3") });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step3).toBe("result3");
    });

    it("should pass context between steps", async () => {
      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync(10) })
        .step({ name: "step2", execute: ({ step1 }) => okAsync(step1 + 5) })
        .step({ name: "step3", execute: ({ step1, step2 }) => okAsync(step1 + step2) });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step3).toBe(25);
    });
  });

  describe("runCtx", () => {
    it("should return full context including deps and all step results", async () => {
      type Deps = { value: number };
      const deps: Deps = { value: 100 };

      const orchestrator = new Orchestrator<string>()
        .step({ name: "deps", execute: () => okAsync(deps) })
        .step({ name: "step1", execute: () => okAsync("a") })
        .step({ name: "step2", execute: () => okAsync("b") });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      const ctx = result._unsafeUnwrap();
      expect(ctx.deps).toEqual({ value: 100 });
      expect(ctx.step1).toBe("a");
      expect(ctx.step2).toBe("b");
    });
  });

  describe("error handling", () => {
    it("should return error when step fails", async () => {
      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync("result1") })
        .step({ name: "step2", execute: () => errAsync("error occurred") })
        .step({ name: "step3", execute: () => okAsync("result3") });
      const result = await orchestrator.run();
      expect(result.isErr()).toBe(true);
      expect(result._unsafeUnwrapErr()).toBe("error occurred");
    });

    it("should not execute steps after error", async () => {
      const step3Mock = vi.fn(() => okAsync("result3"));
      const orchestrator = new Orchestrator<{ msg: string }>()
        .step({ name: "step1", execute: () => okAsync("result1") })
        .step({ name: "step2", execute: () => errAsync({ msg: "error occurred" }) })
        .step({ name: "step3", execute: step3Mock });

      const res = await orchestrator.run();
      expect(res.isErr()).toBe(true);
      expect(step3Mock).not.toHaveBeenCalled();
      if (res.isErr()) {
        expect(res._unsafeUnwrapErr()).toEqual({ msg: "error occurred" });
      }
    });
  });

  describe("rollback", () => {
    it("should execute rollback when step fails", async () => {
      const rollbackMock1 = vi.fn(() => okAsync(undefined));
      const rollbackMock2 = vi.fn(() => okAsync(undefined));
      const rollbackMock3 = vi.fn(() => okAsync(undefined));
      const step3 = vi.fn(() => okAsync(undefined));
      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync("result1"), rollback: rollbackMock1 })
        .step({ name: "step2", execute: () => errAsync("error"), rollback: rollbackMock2 })
        .step({ name: "step3", execute: step3, rollback: rollbackMock3 });

      await orchestrator.run();

      expect(rollbackMock1).toHaveBeenCalled();
      expect(rollbackMock2).not.toHaveBeenCalled();
      expect(step3).not.toHaveBeenCalled();
      expect(rollbackMock3).not.toHaveBeenCalled();
    });

    it("should execute rollbacks in reverse order", async () => {
      const order: Array<string> = [];

      const orchestrator = new Orchestrator<string>()
        .step({
          name: "step1",
          execute: () => okAsync("result1"),
          rollback: () => {
            order.push("rollback1");
            return okAsync(undefined);
          },
        })
        .step({
          name: "step2",
          execute: () => okAsync("result2"),
          rollback: () => {
            order.push("rollback2");
            return okAsync(undefined);
          },
        })
        .step({ name: "step3", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(order).toEqual(["rollback2", "rollback1"]);
    });

    it("should provide context to rollback function", async () => {
      let rollbackCtx: unknown;
      let errorCaught = "";

      const orchestrator = new Orchestrator<string>()
        .step({
          name: "step1",
          execute: () => okAsync(42),
          rollback: (ctx, error) => {
            errorCaught = error;
            rollbackCtx = ctx;
            return okAsync(undefined);
          },
        })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(rollbackCtx).toHaveProperty("step1", 42);
      expect(errorCaught).toEqual("error");
    });

    it("should continue rollback even if one fails", async () => {
      const rollback1Mock = vi.fn(() => okAsync(undefined));
      const rollback2Mock = vi.fn(() => errAsync("rollback error"));
      const onAction = vi.fn();
      const orchestrator = new Orchestrator<string>({ onAction })
        .step({ name: "step1", execute: () => okAsync("result1"), rollback: rollback1Mock })
        .step({ name: "step2", execute: () => okAsync("result2"), rollback: rollback2Mock })
        .step({ name: "step3", execute: () => errAsync("error") });
      await orchestrator.run();

      expect(rollback2Mock).toHaveBeenCalled();
      expect(rollback1Mock).toHaveBeenCalled();
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "end",
          name: "step2",
          phase: "rollback",
          attempts: 3,
          status: "failure",
          timestamp: expect.any(Number),
        }),
      );
    });

    it("should support parameterless rollback function", async () => {
      const rollbackMock = vi.fn(() => okAsync(undefined));

      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync("result1"), rollback: rollbackMock })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(rollbackMock).toHaveBeenCalled();
    });
  });

  describe("Using forEach execution", () => {
    it("should execute step for each item in forEach array", async () => {
      const executeMock = vi.fn((ctx, item: number) => okAsync(item * 2));

      const orchestrator = new Orchestrator<string>().stepEach({
        name: "step1",
        execute: executeMock,
        forEach: () => [1, 2, 3],
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(executeMock).toHaveBeenCalledTimes(3);
      expect(executeMock).toHaveBeenCalledWith({}, 1);
      expect(executeMock).toHaveBeenCalledWith({}, 2);
      expect(executeMock).toHaveBeenCalledWith({}, 3);
    });

    it("should pass context to forEach function", async () => {
      const forEachMock = vi.fn((ctx: { step1: number }) => [ctx.step1, ctx.step1 + 1]);

      const orchestrator = new Orchestrator<string>()
        .step({ name: "step1", execute: () => okAsync(10) })
        .stepEach({
          name: "step2",
          execute: (ctx, item: number) => okAsync(item),
          forEach: forEachMock,
        });

      await orchestrator.run();

      expect(forEachMock).toHaveBeenCalledWith({ step1: 10 });
    });

    it("should execute steps after forEach step", async () => {
      const orchestrator = new Orchestrator<string>()
        .stepEach({
          name: "step1",
          execute: (ctx, item: number) => okAsync(item * 2),
          forEach: () => [1, 2, 3],
        })
        .step({ name: "step2", execute: () => okAsync("final") });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step2).toBe("final");
    });

    it("should expose forEach step results as an array in the context", async () => {
      const orchestrator = new Orchestrator<string>().stepEach({
        name: "step1",
        execute: (ctx, item: number) => okAsync(item * 2),
        forEach: () => [1, 2, 3],
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step1).toEqual([2, 4, 6]);
    });

    it("should let a later step consume the forEach results array", async () => {
      const orchestrator = new Orchestrator<string>()
        .stepEach({
          name: "step1",
          execute: (ctx, item: number) => okAsync(item * 2),
          forEach: () => [1, 2, 3],
        })
        .step({
          name: "step2",
          execute: ({ step1 }) => okAsync(step1.reduce((sum, value) => sum + value, 0)),
        });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().step2).toBe(12);
    });

    it("should handle empty forEach array", async () => {
      const executeMock = vi.fn(() => okAsync("value"));

      const orchestrator = new Orchestrator<string>().stepEach({
        name: "step1",
        execute: executeMock,
        forEach: () => [],
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(executeMock).not.toHaveBeenCalled();
    });

    it("should fail if any forEach iteration fails", async () => {
      const orchestrator = new Orchestrator<string>().stepEach({
        name: "step1",
        execute: (ctx, item: number) => (item === 2 ? errAsync("error on item 2") : okAsync(item)),
        forEach: () => [1, 2, 3],
      });

      const result = await orchestrator.run();

      expect(result.isErr()).toBe(true);
      expect(result._unsafeUnwrapErr()).toBe("error on item 2");
    });

    it("should execute rollback when forEach step fails", async () => {
      const rollbackMock = vi.fn(() => okAsync(undefined));
      const rollbackMock2 = vi.fn(() => okAsync(undefined));
      const orchestrator = new Orchestrator<string>()
        .step({
          name: "step1",
          execute: () => okAsync("setup"),
          rollback: rollbackMock,
        })
        .stepEach({
          name: "step2",
          execute: (ctx, item: number) => (item === 1 ? errAsync("error") : okAsync(item)),
          forEach: () => [1, 2, 3],
          rollback: rollbackMock2,
        });
      await orchestrator.run();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock2).toHaveBeenCalledTimes(2);
    });

    it("should pass the forEach results array to rollback when a later step fails", async () => {
      const rollbackMock = vi.fn(() => okAsync(undefined));
      const orchestrator = new Orchestrator<string>()
        .stepEach({
          name: "step1",
          execute: (ctx, item: number) => okAsync(item * 2),
          forEach: () => [1, 2, 3],
          rollback: rollbackMock,
        })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(rollbackMock).toHaveBeenCalledWith(
        expect.objectContaining({ step1: [2, 4, 6] }),
        "error",
      );
    });

    it("should retry forEach iterations based on retry options", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 2 }).stepEach({
        name: "step1",
        execute: (ctx, item: number) => {
          if (item === 2) {
            attempts++;
            return attempts < 3 ? errAsync("temp error") : okAsync(item);
          }
          return okAsync(item);
        },
        forEach: () => [1, 2, 3],
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(attempts).toBe(3);
    });

    it("should log forEach step execution", async () => {
      const onAction = vi.fn();

      const orchestrator = new Orchestrator<string>({ onAction }).stepEach({
        name: "step1",
        forEach: () => [1],
        execute: (ctx, item) => errAsync("error on item " + item),
        rollback: () => okAsync(undefined),
      });

      await orchestrator.run();

      expect(onAction).toHaveBeenCalledTimes(2);
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "start",
          name: "step1[0]",
          phase: "execute",
        }),
      );
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "end",
          name: "step1[0]",
          phase: "execute",
          status: "failure",
          attempts: 3,
        }),
      );
    });
  });

  describe("retry logic", () => {
    it("should retry failed step based on retries option", async () => {
      let attempts = 0;
      const orchestrator = new Orchestrator<string>({ retries: 2 });
      const result = await orchestrator
        .step({
          name: "step1",
          execute: () => {
            attempts++;
            return attempts < 3 ? errAsync("temp error") : okAsync("success");
          },
        })
        .run();
      expect(result.isOk()).toBe(true);
      expect(attempts).toBe(3);
    });

    it("should respect shouldRetry predicate", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({
        retries: 5,
        shouldRetry: (error: string) => error === "retryable",
      }).step({
        name: "step1",
        execute: () => {
          attempts++;
          return errAsync(attempts === 1 ? "retryable" : "fatal");
        },
      });

      const result = await orchestrator.run();

      expect(result.isErr()).toBe(true);
      expect(attempts).toBe(2);
    });

    it("should use backoffMs function", async () => {
      const backoffFn = vi.fn((i: number) => i * 10);

      const orchestrator = new Orchestrator<string>({
        retries: 2,
        backoffMs: backoffFn,
      }).step({ name: "step1", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(backoffFn).toHaveBeenCalledWith(0);
      expect(backoffFn).toHaveBeenCalledWith(1);
    });

    it("should use static backoffMs value", async () => {
      const startTime = Date.now();

      const orchestrator = new Orchestrator<string>({
        retries: 1,
        backoffMs: 50,
      }).step({ name: "step1", execute: () => errAsync("error") });

      await orchestrator.run();

      const elapsed = Date.now() - startTime;
      expect(elapsed).toBeGreaterThanOrEqual(45);
    });

    it("should call onAction function during step execution", async () => {
      const onAction = vi.fn();

      const orchestrator = new Orchestrator<string>({
        retries: 1,
        onAction,
      }).step({ name: "step1", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "start",
          name: "step1",
          phase: "execute",
          timestamp: expect.any(Number),
        }),
      );
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "end",
          attempts: 2,
          name: "step1",
          phase: "execute",
          status: "failure",
          timestamp: expect.any(Number),
        }),
      );
    });
  });

  describe("logging", () => {
    it("should log step execution", async () => {
      const onAction = vi.fn();

      const orchestrator = new Orchestrator<string>({ onAction })
        .step({ name: "step1", execute: () => okAsync("result") })
        .step({ name: "step2", execute: () => okAsync("result") });

      await orchestrator.run();

      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "start",
          name: "step1",
          phase: "execute",
          timestamp: expect.any(Number),
        }),
      );
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "start",
          name: "step2",
          phase: "execute",
          timestamp: expect.any(Number),
        }),
      );
    });

    it("should log rollback execution", async () => {
      const onAction = vi.fn();

      const orchestrator = new Orchestrator<string>({ onAction })
        .step({
          name: "step1",
          execute: () => okAsync("result"),
          rollback: () => okAsync(undefined),
        })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "start",
          name: "step1",
          phase: "rollback",
          timestamp: expect.any(Number),
        }),
      );
      expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "end",
          name: "step1",
          phase: "rollback",
          attempts: 1,
          status: "success",
          timestamp: expect.any(Number),
        }),
      );
    });
  });

  describe("parallel steps", () => {
    it("runs consecutive parallel steps concurrently", async () => {
      const order: Array<string> = [];

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({
          name: "a",
          execute: () => {
            order.push("a");
            return okAsync("a");
          },
        })
        .step({
          name: "b",
          parallel: true,
          execute: () =>
            ResultAsync.fromPromise(
              delay(20).then(() => {
                order.push("b");
                return "b";
              }),
              () => "err",
            ),
        })
        .step({
          name: "c",
          parallel: true,
          execute: () => {
            order.push("c");
            return okAsync("c");
          },
        })
        .step({
          name: "d",
          execute: () => {
            order.push("d");
            return okAsync("d");
          },
        });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(order[0]).toBe("a");
      expect(order).toContain("b");
      expect(order).toContain("c");
      expect(order[order.length - 1]).toBe("d");
    });

    it("merges parallel step results into context", async () => {
      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({ name: "a", execute: () => okAsync(1) })
        .step({ name: "b", parallel: true, execute: () => okAsync(2) })
        .step({ name: "c", parallel: true, execute: () => okAsync(3) })
        .step({ name: "d", execute: ({ b, c }) => okAsync(b + c) });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().b).toBe(2);
      expect(result._unsafeUnwrap().c).toBe(3);
      expect(result._unsafeUnwrap().d).toBe(5);
    });

    it("parallel steps receive the context snapshot before the group", async () => {
      const bCtx: Array<Record<string, unknown>> = [];
      const cCtx: Array<Record<string, unknown>> = [];

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({ name: "a", execute: () => okAsync("from-a") })
        .step({
          name: "b",
          parallel: true,
          execute: (ctx) => {
            bCtx.push(ctx);
            return okAsync("b");
          },
        })
        .step({
          name: "c",
          parallel: true,
          execute: (ctx) => {
            cCtx.push(ctx);
            return okAsync("c");
          },
        });

      await orchestrator.run();

      expect(bCtx[0]).toEqual({ a: "from-a" });
      expect(cCtx[0]).toEqual({ a: "from-a" });
    });

    it("returns error if any parallel step fails and runs rollbacks", async () => {
      const rollbackA = vi.fn(() => okAsync(undefined));
      const rollbackB = vi.fn(() => okAsync(undefined));

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({ name: "a", execute: () => okAsync("a"), rollback: rollbackA })
        .step({ name: "b", parallel: true, execute: () => okAsync("b"), rollback: rollbackB })
        .step({ name: "c", parallel: true, execute: () => errAsync("boom") });

      const result = await orchestrator.run();

      expect(result.isErr()).toBe(true);
      expect(result._unsafeUnwrapErr()).toBe("boom");
      expect(rollbackB).toHaveBeenCalled();
      expect(rollbackA).toHaveBeenCalled();
    });

    it("sequential step after parallel group waits for all parallel steps", async () => {
      const dMock = vi.fn(() => okAsync("d"));

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({
          name: "b",
          parallel: true,
          execute: () =>
            ResultAsync.fromPromise(
              delay(30).then(() => "b"),
              () => "err",
            ),
        })
        .step({ name: "c", parallel: true, execute: () => okAsync("c") })
        .step({ name: "d", execute: dMock });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(dMock).toHaveBeenCalledWith(expect.objectContaining({ b: "b", c: "c" }));
    });

    it("rollback of successful parallel sibling receives its own output in context", async () => {
      let rollbackCtx: Record<string, unknown> = {};

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({ name: "a", execute: () => okAsync("a") })
        .step({
          name: "b",
          parallel: true,
          execute: () => okAsync("b-value"),
          rollback: (ctx) => {
            rollbackCtx = ctx as Record<string, unknown>;
            return okAsync(undefined);
          },
        })
        .step({ name: "c", parallel: true, execute: () => errAsync("boom") });

      const result = await orchestrator.run();

      expect(result.isErr()).toBe(true);
      expect(rollbackCtx).toHaveProperty("b", "b-value");
      expect(rollbackCtx).toHaveProperty("a", "a");
    });

    it("a solo parallel step (no adjacent parallel) runs like a sequential step", async () => {
      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({ name: "a", execute: () => okAsync(1) })
        .step({ name: "b", parallel: true, execute: () => okAsync(2) })
        .step({ name: "c", execute: ({ a, b }) => okAsync(a + b) });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().c).toBe(3);
    });
  });

  describe("per-step options", () => {
    it("step retries override global retries", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 0 }).step({
        name: "step1",
        execute: () => {
          attempts++;
          return attempts < 3 ? errAsync("temp error") : okAsync("success");
        },
        options: { retries: 2 },
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(attempts).toBe(3);
    });

    it("step retries: 0 overrides global retries", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 5 }).step({
        name: "step1",
        execute: () => {
          attempts++;
          return errAsync("error");
        },
        options: { retries: 0 },
      });

      await orchestrator.run();

      expect(attempts).toBe(1);
    });

    it("step shouldRetry overrides global shouldRetry", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({
        retries: 5,
        shouldRetry: () => true,
      }).step({
        name: "step1",
        execute: () => {
          attempts++;
          return errAsync("fatal");
        },
        options: { shouldRetry: () => false },
      });

      await orchestrator.run();

      expect(attempts).toBe(1);
    });

    it("step onAction is used instead of global onAction for that step", async () => {
      const globalOnAction = vi.fn();
      const stepOnAction = vi.fn();

      const orchestrator = new Orchestrator<string>({ onAction: globalOnAction })
        .step({
          name: "step1",
          execute: () => okAsync("result"),
          options: { onAction: stepOnAction },
        })
        .step({ name: "step2", execute: () => okAsync("result") });

      await orchestrator.run();

      expect(stepOnAction).toHaveBeenCalledWith(expect.objectContaining({ name: "step1" }));
      expect(globalOnAction).not.toHaveBeenCalledWith(expect.objectContaining({ name: "step1" }));
      expect(globalOnAction).toHaveBeenCalledWith(expect.objectContaining({ name: "step2" }));
    });

    it("per-step options do not affect other steps", async () => {
      let step1Attempts = 0;
      let step2Attempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({
          name: "step1",
          execute: () => {
            step1Attempts++;
            return step1Attempts < 3 ? errAsync("temp") : okAsync("ok");
          },
          options: { retries: 2 },
        })
        .step({
          name: "step2",
          execute: () => {
            step2Attempts++;
            return errAsync("error");
          },
        });

      await orchestrator.run();

      expect(step1Attempts).toBe(3);
      expect(step2Attempts).toBe(1);
    });

    it("rollback uses the options of the step that registered it", async () => {
      const globalOnAction = vi.fn();
      const stepOnAction = vi.fn();

      const orchestrator = new Orchestrator<string>({ onAction: globalOnAction })
        .step({
          name: "step1",
          execute: () => okAsync("result"),
          rollback: () => okAsync(undefined),
          options: { onAction: stepOnAction },
        })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(stepOnAction).toHaveBeenCalledWith(
        expect.objectContaining({ name: "step1", phase: "rollback" }),
      );
      expect(globalOnAction).not.toHaveBeenCalledWith(
        expect.objectContaining({ name: "step1", phase: "rollback" }),
      );
    });

    it("rollback retries use step options", async () => {
      let rollbackAttempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 0 })
        .step({
          name: "step1",
          execute: () => okAsync("result"),
          rollback: () => {
            rollbackAttempts++;
            return rollbackAttempts < 3 ? errAsync("rb error") : okAsync(undefined);
          },
          options: { retries: 2 },
        })
        .step({ name: "step2", execute: () => errAsync("error") });

      await orchestrator.run();

      expect(rollbackAttempts).toBe(3);
    });

    it("forEach step with per-step options applies to every iteration", async () => {
      let attempts = 0;

      const orchestrator = new Orchestrator<string>({ retries: 0 }).stepEach({
        name: "step1",
        execute: (ctx, item: number) => {
          if (item === 2) {
            attempts++;
            return attempts < 3 ? errAsync("temp") : okAsync(item);
          }
          return okAsync(item);
        },
        forEach: () => [1, 2, 3],
        options: { retries: 2 },
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(attempts).toBe(3);
    });
  });

  describe("edge cases", () => {
    it("should return error when runLast called without steps", () => {
      const orchestrator = new Orchestrator<string>();
      expect(orchestrator.run()).toEqual(errAsync(new Error("Orchestrator has no steps")));
    });

    it("should handle empty context correctly", async () => {
      const orchestrator = new Orchestrator<string>().step({
        name: "step1",
        execute: ({ deps }) => okAsync(deps),
      });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
    });

    it("should preserve type safety across complex chains", async () => {
      const orchestrator = new Orchestrator<string>()
        .step({ name: "deps", execute: () => okAsync({ config: { timeout: 1000 } }) })
        .step({ name: "fetchData", execute: ({ deps }) => okAsync({ data: deps.config.timeout }) })
        .step({ name: "processData", execute: ({ fetchData }) => okAsync(fetchData.data * 2) })
        .step({
          name: "formatResult",
          execute: ({ processData }) => okAsync(`Result: ${processData}`),
        });

      const result = await orchestrator.run();

      expect(result.isOk()).toBe(true);
      expect(result._unsafeUnwrap().formatResult).toBe("Result: 2000");
    });
  });

  describe("preRun", () => {
    it("runs the steps once and replays their results to later steps", async () => {
      const execute = vi.fn(() => okAsync("auth-result"));
      const pre = await new Orchestrator<string>().step({ name: "auth", execute }).preRun();

      const result = await pre
        ._unsafeUnwrap()
        .step({ name: "handler", execute: ({ auth }) => okAsync(`${auth}!`) })
        .run();

      expect(execute).toHaveBeenCalledTimes(1);
      expect(result._unsafeUnwrap()).toEqual({ auth: "auth-result", handler: "auth-result!" });
    });

    it("fails with the step error and never reaches later steps", async () => {
      const later = vi.fn(() => okAsync("later"));
      const pre = new Orchestrator<string>({ retries: 0 })
        .step({ name: "auth", execute: () => errAsync("unauthorized") })
        .step({ name: "later", execute: later });

      const result = await pre.preRun();

      expect(result._unsafeUnwrapErr()).toBe("unauthorized");
      expect(later).not.toHaveBeenCalled();
    });

    it("does not emit onAction events when the replayed steps run again", async () => {
      const onAction = vi.fn();
      const pre = await new Orchestrator<string>({ onAction })
        .step({ name: "auth", execute: () => okAsync(1) })
        .preRun();
      onAction.mockClear();

      await pre._unsafeUnwrap().run();

      expect(onAction).not.toHaveBeenCalled();
    });
  });
});
