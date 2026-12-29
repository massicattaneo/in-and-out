import {
  adminFtpImagesCleanupInputSchema,
  adminMongoMediaCleanupInputSchema,
  cloneAdminCalendarInputSchema,
  createAdminCalendarInputSchema,
  createAdminEquipmentInputSchema,
  createAdminProcessInputSchema,
  deleteAdminCalendarInputSchema,
  deleteAdminEquipmentInputSchema,
  deleteAdminProcessInputSchema,
  unwrapOrThrowTRPC,
  updateAdminCalendarInputSchema,
  updateAdminCalendarWorkerOrderInputSchema,
  updateAdminCenterInputSchema,
  updateAdminEquipmentInputSchema,
  updateAdminProcessInputSchema,
  updateAdminSettingsInputSchema,
} from "@in-and-out/domain";
import {
  cloneAdminCalendar,
  createAdminCalendar,
  deleteAdminCalendar,
  listAdminCalendars,
  updateAdminCalendar,
  updateAdminCalendarWorkerOrder,
} from "../../repositories/adminCalendars.js";
import { listAdminCenters, updateAdminCenter } from "../../repositories/adminCenters.js";
import {
  createAdminEquipment,
  listAdminEquipments,
  softDeleteAdminEquipment,
  updateAdminEquipment,
} from "../../repositories/adminEquipments.js";
import {
  createAdminProcess,
  listAdminProcesses,
  softDeleteAdminProcess,
  updateAdminProcess,
} from "../../repositories/adminProcesses.js";
import { getAdminSettings, updateAdminSettings } from "../../repositories/adminSettings.js";
import { auditUnusedFtpImages, cleanupUnusedFtpImages } from "../../repositories/ftpMediaCleanup.js";
import { buildGalleryFtpDeleteConfig } from "../../repositories/galleryPhotos.js";
import {
  auditUnusedMongoMediaAssets,
  cleanupUnusedMongoMediaAssets,
} from "../../repositories/mongoMediaCleanup.js";
import { getMongoStorageStats } from "../../repositories/mongoStorageStats.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminSettingsRouter = router({
  get: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "settings",
          execute: ({ mongodb }) =>
            fromMongoPromise(getAdminSettings(mongodb), "Failed to load admin settings"),
        })
        .run()
        .map(({ settings }) => settings),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminSettingsInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "settings",
          execute: ({ mongodb }) => updateAdminSettings(mongodb, input),
        })
        .run()
        .map(({ settings }) => settings),
    );
  }),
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
                cleanupUnusedFtpImages(mongodb, buildGalleryFtpDeleteConfig(ctx.ftpBackup), input.mediaPaths),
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
            fromMongoPromise(auditUnusedMongoMediaAssets(mongodb), "No se pudieron analizar las imágenes de MongoDB"),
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
});

export const adminCentersRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "centers",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminCenters(mongodb), "Failed to load centers"),
        })
        .run()
        .map(({ centers }) => centers),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminCenterInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "center",
          execute: ({ mongodb }) => updateAdminCenter(mongodb, input),
        })
        .run()
        .map(({ center }) => center),
    );
  }),
});

export const adminEquipmentsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "equipments",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminEquipments(mongodb), "Failed to load equipments"),
        })
        .run()
        .map(({ equipments }) => equipments),
    );
  }),
  create: desktopAdminProcedure
    .input(createAdminEquipmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "equipment",
            execute: ({ mongodb }) => createAdminEquipment(mongodb, input),
          })
          .run()
          .map(({ equipment }) => equipment),
      );
    }),
  update: desktopAdminProcedure
    .input(updateAdminEquipmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "equipment",
            execute: ({ mongodb }) => updateAdminEquipment(mongodb, input),
          })
          .run()
          .map(({ equipment }) => equipment),
      );
    }),
  delete: desktopAdminProcedure
    .input(deleteAdminEquipmentInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedEquipment",
            execute: ({ mongodb }) => softDeleteAdminEquipment(mongodb, input),
          })
          .run()
          .map(({ deletedEquipment }) => deletedEquipment),
      );
    }),
});

export const adminProtocolsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "processes",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminProcesses(mongodb), "Failed to load processes"),
        })
        .run()
        .map(({ processes }) => processes),
    );
  }),
  create: desktopAdminProcedure.input(createAdminProcessInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "process",
          execute: ({ mongodb }) => createAdminProcess(mongodb, input),
        })
        .run()
        .map(({ process }) => process),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminProcessInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "process",
          execute: ({ mongodb }) => updateAdminProcess(mongodb, input),
        })
        .run()
        .map(({ process }) => process),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminProcessInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedProcess",
          execute: ({ mongodb }) => softDeleteAdminProcess(mongodb, input),
        })
        .run()
        .map(({ deletedProcess }) => deletedProcess),
    );
  }),
});

export const adminCalendarsRouter = router({
  list: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "calendars",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminCalendars(mongodb), "Failed to load calendars"),
        })
        .run()
        .map(({ calendars }) => calendars),
    );
  }),
  create: desktopAdminProcedure.input(createAdminCalendarInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "calendar",
          execute: ({ mongodb }) => createAdminCalendar(mongodb, input),
        })
        .run()
        .map(({ calendar }) => calendar),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminCalendarInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "calendar",
          execute: ({ mongodb }) => updateAdminCalendar(mongodb, input),
        })
        .run()
        .map(({ calendar }) => calendar),
    );
  }),
  clone: desktopAdminProcedure.input(cloneAdminCalendarInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "cloned",
          execute: ({ mongodb }) => cloneAdminCalendar(mongodb, input),
        })
        .run()
        .map(({ cloned }) => cloned),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminCalendarInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedCalendar",
          execute: ({ mongodb }) => deleteAdminCalendar(mongodb, input),
        })
        .run()
        .map(({ deletedCalendar }) => deletedCalendar),
    );
  }),
  updateWorkerOrder: desktopAdminProcedure
    .input(updateAdminCalendarWorkerOrderInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "workerOrder",
            execute: ({ mongodb }) => updateAdminCalendarWorkerOrder(mongodb, input),
          })
          .run()
          .map(({ workerOrder }) => workerOrder),
      );
    }),
});
