import { apiError, newsPageInputSchema, unwrapOrThrowTRPC } from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import { z } from "zod";
import { getActiveSeasonalAnimation } from "../../repositories/adminSettings.js";
import { listPublicGalleryPhotos } from "../../repositories/galleryPhotos.js";
import { fetchPublicGiftByOrderAndIndex } from "../../repositories/gifts.js";
import { findNewsBySlug, listHomeHighlights, listNewsPage } from "../../repositories/highlights.js";
import { fromMongoPromise } from "../helpers.js";
import { publicProcedure, router } from "../trpc.js";

export const highlightsRouter = router({
  home: publicProcedure.query(({ ctx }) => {
    const authenticated = Boolean(ctx.session?.user);
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "highlights",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              listHomeHighlights(mongodb, { authenticated }),
              "Failed to load home highlights",
            ),
        })
        .run()
        .map(({ highlights }) => highlights),
    );
  }),
});

export const newsRouter = router({
  list: publicProcedure.input(newsPageInputSchema.optional()).query(({ ctx, input }) => {
    const offset = input?.offset ?? 0;
    const limit = input?.limit ?? 12;
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "newsPage",
          execute: ({ mongodb }) =>
            fromMongoPromise(listNewsPage(mongodb, { offset, limit }), "Failed to load news list"),
        })
        .run()
        .map(({ newsPage }) => newsPage),
    );
  }),
  bySlug: publicProcedure
    .input(z.object({ slug: z.string().trim().min(1) }))
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "newsDetail",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findNewsBySlug(mongodb, input.slug),
                "Failed to load news article",
              ).andThen((detail) =>
                detail
                  ? okAsync(detail)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "News article not found",
                        service: "news",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ newsDetail }) => newsDetail),
      );
    }),
});

export const giftsRouter = router({
  byId: publicProcedure
    .input(
      z.object({
        orderId: z.string().trim().min(1),
        index: z.number().int().nonnegative(),
      }),
    )
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "gift",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchPublicGiftByOrderAndIndex(mongodb, input.orderId, input.index),
                "Failed to load gift card",
              ).andThen((gift) =>
                gift
                  ? okAsync(gift)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Gift card not found or not yet completed",
                        service: "gifts",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ gift }) => gift),
      );
    }),
});

export const seasonalRouter = router({
  animation: publicProcedure.query(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "seasonalAnimation",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              getActiveSeasonalAnimation(mongodb),
              "Failed to resolve active seasonal animation",
            ),
        })
        .run()
        .map(({ seasonalAnimation }) => seasonalAnimation),
    ),
  ),
});

export const galleryRouter = router({
  list: publicProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "galleryPhotos",
          execute: ({ mongodb }) =>
            fromMongoPromise(listPublicGalleryPhotos(mongodb), "Failed to load gallery photos"),
        })
        .run()
        .map(({ galleryPhotos }) => galleryPhotos),
    );
  }),
});
