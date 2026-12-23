import {
  adminDeleteGalleryPhotoInputSchema,
  adminUpdateGalleryPhotoInputSchema,
  apiError,
  createAdminBeautyPartyInputSchema,
  createAdminNewsInputSchema,
  createAdminPromotionInputSchema,
  deleteAdminBeautyPartyInputSchema,
  deleteAdminNewsInputSchema,
  deleteAdminPromotionInputSchema,
  unwrapOrThrowTRPC,
  updateAdminBeautyPartyInputSchema,
  updateAdminNewsInputSchema,
  updateAdminPromotionInputSchema,
} from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import {
  createAdminBeautyParty,
  listAdminBeautyParties,
  softDeleteAdminBeautyParty,
  updateAdminBeautyParty,
} from "../../repositories/adminBeautyParties.js";
import {
  createAdminNews,
  listAdminNews,
  softDeleteAdminNews,
  updateAdminNews,
} from "../../repositories/adminNews.js";
import {
  createAdminPromotion,
  listAdminPromotions,
  softDeleteAdminPromotion,
  updateAdminPromotion,
} from "../../repositories/adminPromotions.js";
import {
  buildGalleryFtpDeleteConfig,
  deleteAdminGalleryPhoto,
  listAdminGalleryPhotos,
  updateAdminGalleryPhoto,
} from "../../repositories/galleryPhotos.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminBeautyPartiesRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "beautyParties",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminBeautyParties(mongodb), "Failed to load beauty parties"),
        })
        .run()
        .map(({ beautyParties }) => beautyParties),
    );
  }),
  create: desktopAdminProcedure
    .input(createAdminBeautyPartyInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "beautyParty",
            execute: ({ mongodb }) => createAdminBeautyParty(mongodb, input),
          })
          .run()
          .map(({ beautyParty }) => beautyParty),
      );
    }),
  update: desktopAdminProcedure
    .input(updateAdminBeautyPartyInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "beautyParty",
            execute: ({ mongodb }) => updateAdminBeautyParty(mongodb, input),
          })
          .run()
          .map(({ beautyParty }) => beautyParty),
      );
    }),
  delete: desktopAdminProcedure
    .input(deleteAdminBeautyPartyInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedBeautyParty",
            execute: ({ mongodb }) => softDeleteAdminBeautyParty(mongodb, input),
          })
          .run()
          .map(({ deletedBeautyParty }) => deletedBeautyParty),
      );
    }),
});

export const adminPromotionsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "promotions",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminPromotions(mongodb), "Failed to load promotions"),
        })
        .run()
        .map(({ promotions }) => promotions),
    );
  }),
  create: desktopAdminProcedure
    .input(createAdminPromotionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "promotion",
            execute: ({ mongodb }) => createAdminPromotion(mongodb, input),
          })
          .run()
          .map(({ promotion }) => promotion),
      );
    }),
  update: desktopAdminProcedure
    .input(updateAdminPromotionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "promotion",
            execute: ({ mongodb }) => updateAdminPromotion(mongodb, input),
          })
          .run()
          .map(({ promotion }) => promotion),
      );
    }),
  delete: desktopAdminProcedure
    .input(deleteAdminPromotionInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedPromotion",
            execute: ({ mongodb }) => softDeleteAdminPromotion(mongodb, input),
          })
          .run()
          .map(({ deletedPromotion }) => deletedPromotion),
      );
    }),
});

export const adminNewsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "news",
          execute: ({ mongodb }) => fromMongoPromise(listAdminNews(mongodb), "Failed to load news"),
        })
        .run()
        .map(({ news }) => news),
    );
  }),
  create: desktopAdminProcedure.input(createAdminNewsInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "newsItem",
          execute: ({ mongodb }) => createAdminNews(mongodb, input),
        })
        .run()
        .map(({ newsItem }) => newsItem),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminNewsInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "newsItem",
          execute: ({ mongodb }) => updateAdminNews(mongodb, input),
        })
        .run()
        .map(({ newsItem }) => newsItem),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminNewsInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedNews",
          execute: ({ mongodb }) => softDeleteAdminNews(mongodb, input),
        })
        .run()
        .map(({ deletedNews }) => deletedNews),
    );
  }),
});

export const adminGalleryRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "galleryPhotos",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminGalleryPhotos(mongodb), "Failed to load gallery photos"),
        })
        .run()
        .map(({ galleryPhotos }) => galleryPhotos),
    );
  }),
  update: desktopAdminProcedure
    .input(adminUpdateGalleryPhotoInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updatedPhoto",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                updateAdminGalleryPhoto(mongodb, input),
                "Failed to update gallery photo",
              ).andThen((photo) =>
                photo
                  ? okAsync(photo)
                  : errAsync(
                      apiError({
                        message: "Foto no encontrada.",
                        code: "NOT_FOUND",
                        service: "Gallery",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ updatedPhoto }) => updatedPhoto),
      );
    }),
  delete: desktopAdminProcedure
    .input(adminDeleteGalleryPhotoInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedPhoto",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                deleteAdminGalleryPhoto(mongodb, input.id, {
                  ftp: buildGalleryFtpDeleteConfig(ctx.ftpBackup),
                }),
                "Failed to delete gallery photo",
              ).andThen((result) =>
                result
                  ? okAsync(result)
                  : errAsync(
                      apiError({
                        message: "Foto no encontrada.",
                        code: "NOT_FOUND",
                        service: "Gallery",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ deletedPhoto }) => deletedPhoto),
      );
    }),
});
