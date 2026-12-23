import {
  createAdminBonusInputSchema,
  createAdminProductInputSchema,
  createAdminTreatmentInputSchema,
  deleteAdminBonusInputSchema,
  deleteAdminProductInputSchema,
  deleteAdminTreatmentInputSchema,
  unwrapOrThrowTRPC,
  updateAdminBonusInputSchema,
  updateAdminProductInputSchema,
  updateAdminTreatmentInputSchema,
} from "@in-and-out/domain";
import {
  createAdminBonus,
  listAdminBonuses,
  softDeleteAdminBonus,
  updateAdminBonus,
} from "../../repositories/adminBonuses.js";
import {
  createAdminProduct,
  listAdminProducts,
  softDeleteAdminProduct,
  updateAdminProduct,
} from "../../repositories/adminProducts.js";
import {
  createAdminTreatment,
  listAdminTreatments,
  softDeleteAdminTreatment,
  updateAdminTreatment,
} from "../../repositories/adminTreatments.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminTreatmentsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "treatments",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminTreatments(mongodb), "Failed to load treatments"),
        })
        .run()
        .map(({ treatments }) => treatments),
    );
  }),
  create: desktopAdminProcedure
    .input(createAdminTreatmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "treatment",
            execute: ({ mongodb }) => createAdminTreatment(mongodb, input),
          })
          .run()
          .map(({ treatment }) => treatment),
      );
    }),
  update: desktopAdminProcedure
    .input(updateAdminTreatmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "treatment",
            execute: ({ mongodb }) => updateAdminTreatment(mongodb, input),
          })
          .run()
          .map(({ treatment }) => treatment),
      );
    }),
  delete: desktopAdminProcedure
    .input(deleteAdminTreatmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedTreatment",
            execute: ({ mongodb }) => softDeleteAdminTreatment(mongodb, input),
          })
          .run()
          .map(({ deletedTreatment }) => deletedTreatment),
      );
    }),
});

export const adminProductsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "products",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminProducts(mongodb), "Failed to load products"),
        })
        .run()
        .map(({ products }) => products),
    );
  }),
  create: desktopAdminProcedure.input(createAdminProductInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "product",
          execute: ({ mongodb }) => createAdminProduct(mongodb, input),
        })
        .run()
        .map(({ product }) => product),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminProductInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "product",
          execute: ({ mongodb }) => updateAdminProduct(mongodb, input),
        })
        .run()
        .map(({ product }) => product),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminProductInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedProduct",
          execute: ({ mongodb }) => softDeleteAdminProduct(mongodb, input),
        })
        .run()
        .map(({ deletedProduct }) => deletedProduct),
    );
  }),
});

export const adminBonusesRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bonuses",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminBonuses(mongodb), "Failed to load bonuses"),
        })
        .run()
        .map(({ bonuses }) => bonuses),
    );
  }),
  create: desktopAdminProcedure.input(createAdminBonusInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bonus",
          execute: ({ mongodb }) => createAdminBonus(mongodb, input),
        })
        .run()
        .map(({ bonus }) => bonus),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminBonusInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bonus",
          execute: ({ mongodb }) => updateAdminBonus(mongodb, input),
        })
        .run()
        .map(({ bonus }) => bonus),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminBonusInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedBonus",
          execute: ({ mongodb }) => softDeleteAdminBonus(mongodb, input),
        })
        .run()
        .map(({ deletedBonus }) => deletedBonus),
    );
  }),
});
