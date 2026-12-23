import {
  desktopCashCreateInputSchema,
  desktopCashDayInputSchema,
  desktopCashDeleteInputSchema,
  desktopCashDepositInputSchema,
  desktopCashUpdateInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  createDesktopCashDeposit,
  createDesktopCashEntry,
  deleteDesktopCashEntry,
  fetchDesktopCashDay,
  updateDesktopCashEntry,
} from "../../repositories/desktopCash.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopCenterProcedure, router } from "../trpc.js";

export const desktopCashRouter = router({
  day: desktopCenterProcedure.input(desktopCashDayInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "cashDay",
          execute: ({ mongodb, desktopUser }) =>
            fromMongoPromise(
              fetchDesktopCashDay(mongodb, desktopUser, input.date),
              "Failed to load cash movements",
            ),
        })
        .run()
        .map(({ cashDay }) => cashDay),
    );
  }),
  create: desktopCenterProcedure.input(desktopCashCreateInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "createCash",
          execute: ({ mongodb, desktopUser }) =>
            createDesktopCashEntry(mongodb, desktopUser, input),
        })
        .run()
        .map(({ createCash }) => createCash),
    );
  }),
  createDeposit: desktopCenterProcedure
    .input(desktopCashDepositInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createDeposit",
            execute: ({ mongodb, desktopUser }) =>
              createDesktopCashDeposit(mongodb, desktopUser, input),
          })
          .run()
          .map(({ createDeposit }) => createDeposit),
      );
    }),
  update: desktopCenterProcedure.input(desktopCashUpdateInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "updateCash",
          execute: ({ mongodb, desktopUser }) =>
            updateDesktopCashEntry(mongodb, desktopUser, input),
        })
        .run()
        .map(({ updateCash }) => updateCash),
    );
  }),
  delete: desktopCenterProcedure.input(desktopCashDeleteInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deleteCash",
          execute: ({ mongodb, desktopUser }) =>
            deleteDesktopCashEntry(mongodb, desktopUser, input.id),
        })
        .run()
        .map(({ deleteCash }) => deleteCash),
    );
  }),
});
