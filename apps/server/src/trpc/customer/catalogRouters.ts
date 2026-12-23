import { unwrapOrThrowTRPC } from "@in-and-out/domain";
import {
  buildPublicBeautyParties,
  fetchActiveBeautyParties,
} from "../../repositories/beautyParties.js";
import {
  buildPublicBonuses,
  fetchActiveBonusCards,
  fetchAllNonDeletedTreatments,
} from "../../repositories/bonuses.js";
import {
  buildPublicCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../../repositories/centers.js";
import {
  buildBestSellingProducts,
  buildPublicProducts,
  fetchActiveProductPromotions,
  fetchActiveProducts,
  fetchTopSoldProductIds,
} from "../../repositories/products.js";
import {
  buildMostRequestedTreatments,
  buildPublicTreatments,
  fetchActiveTreatmentPromotions,
  fetchActiveTreatments,
  fetchTopRequestedTreatmentIds,
} from "../../repositories/treatments.js";
import { fromMongoPromise } from "../helpers.js";
import { publicProcedure, router } from "../trpc.js";

export const centersRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "centers",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActivePhysicalCenters(mongodb), "Failed to load beauty centers"),
        })
        .step({
          name: "weeklyHours",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              deriveWeeklyHoursByCenter(mongodb),
              "Failed to load weekly opening hours",
            ),
        })
        .step({
          name: "closures",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchStudioClosures(mongodb), "Failed to load studio closures"),
        })
        .run()
        .map(({ centers, weeklyHours, closures }) =>
          buildPublicCenters(centers, weeklyHours, closures),
        ),
    );
  }),
});

export const treatmentsRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "treatments",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveTreatments(mongodb), "Failed to load treatments"),
        })
        .step({
          name: "promotions",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchActiveTreatmentPromotions(mongodb),
              "Failed to load active promotions",
            ),
        })
        .run()
        .map(({ treatments, promotions }) => buildPublicTreatments(treatments, promotions)),
    );
  }),
  mostRequested: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "treatments",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveTreatments(mongodb), "Failed to load treatments"),
        })
        .step({
          name: "promotions",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchActiveTreatmentPromotions(mongodb),
              "Failed to load active promotions",
            ),
        })
        .step({
          name: "bookingCounts",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchTopRequestedTreatmentIds(mongodb),
              "Failed to load booking popularity",
            ),
        })
        .run()
        .map(({ treatments, promotions, bookingCounts }) =>
          buildMostRequestedTreatments(treatments, promotions, bookingCounts, 5),
        ),
    );
  }),
});

export const bonusesRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "bonusCards",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveBonusCards(mongodb), "Failed to load bonus packs"),
        })
        .step({
          name: "treatments",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchAllNonDeletedTreatments(mongodb),
              "Failed to load bonus treatment details",
            ),
        })
        .run()
        .map(({ bonusCards, treatments }) => buildPublicBonuses(bonusCards, treatments)),
    );
  }),
});

export const beautyPartiesRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "beautyParties",
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveBeautyParties(mongodb), "Failed to load beauty parties"),
        })
        .run()
        .map(({ beautyParties }) => buildPublicBeautyParties(beautyParties)),
    );
  }),
});

export const productsRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    const authenticated = Boolean(ctx.session?.user);
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "products",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveProducts(mongodb), "Failed to load products"),
        })
        .step({
          name: "promotions",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchActiveProductPromotions(mongodb),
              "Failed to load active product promotions",
            ),
        })
        .run()
        .map(({ products, promotions }) =>
          buildPublicProducts(products, promotions, { authenticated }),
        ),
    );
  }),
  bestSellers: publicProcedure.query(({ ctx }) => {
    const authenticated = Boolean(ctx.session?.user);
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "products",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(fetchActiveProducts(mongodb), "Failed to load products"),
        })
        .step({
          name: "promotions",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchActiveProductPromotions(mongodb),
              "Failed to load active product promotions",
            ),
        })
        .step({
          name: "salesCounts",
          parallel: true,
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchTopSoldProductIds(mongodb),
              "Failed to load product sales popularity",
            ),
        })
        .run()
        .map(({ products, promotions, salesCounts }) =>
          buildBestSellingProducts(products, promotions, salesCounts, {
            authenticated,
            limit: 5,
          }),
        ),
    );
  }),
});
