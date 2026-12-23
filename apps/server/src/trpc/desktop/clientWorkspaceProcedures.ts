import {
  desktopBonusCompletePayInputSchema,
  desktopBonusDeleteInputSchema,
  desktopBonusReactivateSessionInputSchema,
  desktopBonusSessionMutationInputSchema,
  desktopBonusUseCreditInputSchema,
  desktopClientPurchaseCartInputSchema,
  desktopClientSellBonusInputSchema,
  desktopOrderCartItemActionInputSchema,
  desktopOrderGiftToClientInputSchema,
  desktopOrderTreatmentActionInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import {
  completeDesktopBonusPayment,
  convertDesktopOrderBonusCard,
  convertDesktopOrderTreatmentsToBonus,
  deleteDesktopBonusWithCash,
  fetchDesktopCatalogFinder,
  giftDesktopOrderItemToClient,
  markDesktopOrderProductSent,
  purchaseDesktopClientCart,
  reactivateDesktopBonusSession,
  sellDesktopClientBonus,
  useDesktopBonusCredit,
  useDesktopBonusSession,
  useDesktopOrderTreatment,
} from "../../repositories/desktopClientWorkspace.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopCenterProcedure } from "../trpc.js";

export const desktopClientWorkspaceProcedures = {
  useBonusSession: desktopCenterProcedure
    .input(desktopBonusSessionMutationInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "useBonusSession",
            execute: ({ mongodb, desktopUser }) =>
              useDesktopBonusSession(mongodb, desktopUser, input),
          })
          .run()
          .map(({ useBonusSession }) => useBonusSession),
      );
    }),
  reactivateBonusSession: desktopCenterProcedure
    .input(desktopBonusReactivateSessionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reactivateBonusSession",
            execute: ({ mongodb }) => reactivateDesktopBonusSession(mongodb, input),
          })
          .run()
          .map(({ reactivateBonusSession }) => reactivateBonusSession),
      );
    }),
  useBonusCredit: desktopCenterProcedure
    .input(desktopBonusUseCreditInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "useBonusCredit",
            execute: ({ mongodb, desktopUser }) =>
              useDesktopBonusCredit(mongodb, desktopUser, input),
          })
          .run()
          .map(({ useBonusCredit }) => useBonusCredit),
      );
    }),
  completeBonusPayment: desktopCenterProcedure
    .input(desktopBonusCompletePayInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "completeBonusPayment",
            execute: ({ mongodb, desktopUser }) =>
              completeDesktopBonusPayment(mongodb, desktopUser, input),
          })
          .run()
          .map(({ completeBonusPayment }) => completeBonusPayment),
      );
    }),
  deleteBonusWithCash: desktopCenterProcedure
    .input(desktopBonusDeleteInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deleteBonusWithCash",
            execute: ({ mongodb }) => deleteDesktopBonusWithCash(mongodb, input.bonusId),
          })
          .run()
          .map(({ deleteBonusWithCash }) => deleteBonusWithCash),
      );
    }),
  useOrderTreatment: desktopCenterProcedure
    .input(desktopOrderTreatmentActionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "useOrderTreatment",
            execute: ({ mongodb }) => useDesktopOrderTreatment(mongodb, input),
          })
          .run()
          .map(({ useOrderTreatment }) => useOrderTreatment),
      );
    }),
  convertOrderTreatmentBonus: desktopCenterProcedure
    .input(desktopOrderTreatmentActionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "convertOrderTreatmentBonus",
            execute: ({ mongodb }) => convertDesktopOrderTreatmentsToBonus(mongodb, input),
          })
          .run()
          .map(({ convertOrderTreatmentBonus }) => convertOrderTreatmentBonus),
      );
    }),
  convertOrderBonusCard: desktopCenterProcedure
    .input(desktopOrderCartItemActionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "convertOrderBonusCard",
            execute: ({ mongodb }) => convertDesktopOrderBonusCard(mongodb, input),
          })
          .run()
          .map(({ convertOrderBonusCard }) => convertOrderBonusCard),
      );
    }),
  giftOrderItemToClient: desktopCenterProcedure
    .input(desktopOrderGiftToClientInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "giftOrderItemToClient",
            execute: ({ mongodb }) => giftDesktopOrderItemToClient(mongodb, input),
          })
          .run()
          .map(({ giftOrderItemToClient }) => giftOrderItemToClient),
      );
    }),
  markOrderProductSent: desktopCenterProcedure
    .input(desktopOrderCartItemActionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "markOrderProductSent",
            execute: ({ mongodb }) => markDesktopOrderProductSent(mongodb, input),
          })
          .run()
          .map(({ markOrderProductSent }) => markOrderProductSent),
      );
    }),
  catalog: desktopCenterProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "clientCatalog",
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchDesktopCatalogFinder(mongodb), "Failed to load catalog"),
        })
        .run()
        .map(({ clientCatalog }) => clientCatalog),
    );
  }),
  purchaseCart: desktopCenterProcedure
    .input(desktopClientPurchaseCartInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "purchaseCart",
            execute: ({ mongodb, desktopUser }) =>
              purchaseDesktopClientCart(mongodb, desktopUser, input),
          })
          .run()
          .map(({ purchaseCart }) => purchaseCart),
      );
    }),
  sellBonus: desktopCenterProcedure
    .input(desktopClientSellBonusInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "sellBonus",
            execute: ({ mongodb, desktopUser }) =>
              sellDesktopClientBonus(mongodb, desktopUser, input),
          })
          .run()
          .map(({ sellBonus }) => sellBonus),
      );
    }),
};
