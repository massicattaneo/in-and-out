import {
  desktopConvertOnlineGiftInputSchema,
  desktopMarkOrderProductsSentInputSchema,
  desktopResolveQrInputSchema,
  desktopUseOnlineGiftInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  convertDesktopOnlineGiftToClientBonus,
  fetchDesktopPendingOnlineGifts,
  fetchDesktopPendingProductOrders,
  markDesktopOnlineGiftUsed,
  markDesktopOrderProductsSent,
  resolveDesktopQrCode,
} from "../../repositories/desktopOrders.js";
import { desktopCenterProcedure, router } from "../trpc.js";

export const desktopOrdersRouter = router({
  pendingProducts: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "pendingProductOrders",
          execute: ({ mongodb }) => fetchDesktopPendingProductOrders(mongodb),
        })
        .run()
        .map(({ pendingProductOrders }) => pendingProductOrders),
    );
  }),
  markProductsSent: desktopCenterProcedure
    .input(desktopMarkOrderProductsSentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "markOrderProductsSent",
            execute: ({ mongodb }) => markDesktopOrderProductsSent(mongodb, input),
          })
          .run()
          .map(({ markOrderProductsSent }) => markOrderProductsSent),
      );
    }),
  pendingGifts: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "pendingOnlineGifts",
          execute: ({ mongodb }) => fetchDesktopPendingOnlineGifts(mongodb),
        })
        .run()
        .map(({ pendingOnlineGifts }) => pendingOnlineGifts),
    );
  }),
  markGiftUsed: desktopCenterProcedure
    .input(desktopUseOnlineGiftInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "markOnlineGiftUsed",
            execute: ({ mongodb }) => markDesktopOnlineGiftUsed(mongodb, input),
          })
          .run()
          .map(({ markOnlineGiftUsed }) => markOnlineGiftUsed),
      );
    }),
  convertGiftToBonus: desktopCenterProcedure
    .input(desktopConvertOnlineGiftInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "convertOnlineGiftToBonus",
            execute: ({ mongodb }) => convertDesktopOnlineGiftToClientBonus(mongodb, input),
          })
          .run()
          .map(({ convertOnlineGiftToBonus }) => convertOnlineGiftToBonus),
      );
    }),
  resolveQr: desktopCenterProcedure.input(desktopResolveQrInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "resolveQr",
          execute: ({ mongodb }) => resolveDesktopQrCode(mongodb, input),
        })
        .run()
        .map(({ resolveQr }) => resolveQr),
    );
  }),
});
