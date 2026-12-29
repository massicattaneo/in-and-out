import {
  adminBookingLogsSearchInputSchema,
  adminClientMergeIdsInputSchema,
  adminFindDuplicateClientsInputSchema,
  adminFtpImagesCleanupInputSchema,
  adminMongoHistoryAuditInputSchema,
  adminMongoHistoryCleanupInputSchema,
  adminMongoMediaCleanupInputSchema,
  adminSearchMergeClientsInputSchema,
  unwrapOrThrowTRPC,
  updateAdminSettingsInputSchema,
} from "@in-and-out/domain";
import { searchAdminBookingLogs } from "../../repositories/adminBookingLogs.js";
import {
  executeClientMerge,
  findDuplicateClients,
  previewClientMerge,
  searchMergeClients,
} from "../../repositories/adminClientMerge.js";
import { getAdminSettings, updateAdminSettings } from "../../repositories/adminSettings.js";
import { auditUnusedFtpImages, cleanupUnusedFtpImages } from "../../repositories/ftpMediaCleanup.js";
import { buildGalleryFtpDeleteConfig } from "../../repositories/galleryPhotos.js";
import {
  auditOldMongoHistory,
  cleanupOldMongoHistory,
} from "../../repositories/mongoHistoryCleanup.js";
import {
  auditUnusedMongoMediaAssets,
  cleanupUnusedMongoMediaAssets,
} from "../../repositories/mongoMediaCleanup.js";
import { getMongoStorageStats } from "../../repositories/mongoStorageStats.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminSettingsRouter = router({
  get: desktopAdminProcedure.query(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "settings",
          execute: ({ mongodb }) =>
            fromMongoPromise(getAdminSettings(mongodb), "Failed to load admin settings"),
        })
        .run()
        .map(({ settings }) => settings),
    ),
  ),
  update: desktopAdminProcedure.input(updateAdminSettingsInputSchema).mutation(({ ctx, input }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "settings",
          execute: ({ mongodb }) => updateAdminSettings(mongodb, input),
        })
        .run()
        .map(({ settings }) => settings),
    ),
  ),
  auditUnusedFtpImages: desktopAdminProcedure.mutation(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "audit",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              auditUnusedFtpImages(mongodb, buildGalleryFtpDeleteConfig(ctx.ftpBackup)),
              "No se pudo analizar las imágenes del FTP",
            ),
        })
        .run()
        .map(({ audit }) => audit),
    ),
  ),
  cleanupUnusedFtpImages: desktopAdminProcedure
    .input(adminFtpImagesCleanupInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cleanup",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                cleanupUnusedFtpImages(
                  mongodb,
                  buildGalleryFtpDeleteConfig(ctx.ftpBackup),
                  input.mediaPaths,
                ),
                "No se pudieron eliminar las imágenes del FTP",
              ),
          })
          .run()
          .map(({ cleanup }) => cleanup),
      ),
    ),
  auditUnusedMongoMedia: desktopAdminProcedure.mutation(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "audit",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              auditUnusedMongoMediaAssets(mongodb),
              "No se pudieron analizar las imágenes de MongoDB",
            ),
        })
        .run()
        .map(({ audit }) => audit),
    ),
  ),
  cleanupUnusedMongoMedia: desktopAdminProcedure
    .input(adminMongoMediaCleanupInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cleanup",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                cleanupUnusedMongoMediaAssets(mongodb, input.paths),
                "No se pudieron eliminar las imágenes de MongoDB",
              ),
          })
          .run()
          .map(({ cleanup }) => cleanup),
      ),
    ),
  getMongoStorageStats: desktopAdminProcedure.mutation(({ ctx }) =>
    unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "stats",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              getMongoStorageStats(mongodb),
              "No se pudieron obtener las estadísticas de uso de MongoDB",
            ),
        })
        .run()
        .map(({ stats }) => stats),
    ),
  ),
  auditOldMongoHistory: desktopAdminProcedure
    .input(adminMongoHistoryAuditInputSchema.optional())
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "audit",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                auditOldMongoHistory(mongodb, input),
                "No se pudo analizar el histórico antiguo de MongoDB",
              ),
          })
          .run()
          .map(({ audit }) => audit),
      ),
    ),
  cleanupOldMongoHistory: desktopAdminProcedure
    .input(adminMongoHistoryCleanupInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cleanup",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                cleanupOldMongoHistory(mongodb, input),
                "No se pudo limpiar el histórico antiguo de MongoDB",
              ),
          })
          .run()
          .map(({ cleanup }) => cleanup),
      ),
    ),
  searchBookingLogs: desktopAdminProcedure
    .input(adminBookingLogsSearchInputSchema.optional())
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "logs",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                searchAdminBookingLogs(mongodb, input),
                "No se pudieron consultar los logs de citas",
              ),
          })
          .run()
          .map(({ logs }) => logs),
      ),
    ),
  searchMergeClients: desktopAdminProcedure
    .input(adminSearchMergeClientsInputSchema)
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clients",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                searchMergeClients(mongodb, input.query, input.limit),
                "No se pudieron buscar clientes para fusionar",
              ),
          })
          .run()
          .map(({ clients }) => clients),
      ),
    ),
  findDuplicateClients: desktopAdminProcedure
    .input(adminFindDuplicateClientsInputSchema.optional())
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "duplicates",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDuplicateClients(mongodb, input),
                "No se pudieron detectar clientes duplicados",
              ),
          })
          .run()
          .map(({ duplicates }) => duplicates),
      ),
    ),
  previewClientMerge: desktopAdminProcedure
    .input(adminClientMergeIdsInputSchema)
    .query(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "preview",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                previewClientMerge(mongodb, input),
                "No se pudo previsualizar la fusión de clientes",
              ),
          })
          .run()
          .map(({ preview }) => preview),
      ),
    ),
  executeClientMerge: desktopAdminProcedure
    .input(adminClientMergeIdsInputSchema)
    .mutation(({ ctx, input }) =>
      unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "result",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                executeClientMerge(mongodb, input),
                "No se pudo ejecutar la fusión de clientes",
              ),
          })
          .run()
          .map(({ result }) => result),
      ),
    ),
});
