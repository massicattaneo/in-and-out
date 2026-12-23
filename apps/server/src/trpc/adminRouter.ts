import {
  adminClientsRouter,
  adminDashboardRouter,
  adminStatisticsRouter,
} from "./admin/analyticsRouter.js";
import { adminAuthRouter, adminSessionsRouter } from "./admin/authRouter.js";
import {
  adminBonusesRouter,
  adminProductsRouter,
  adminTreatmentsRouter,
} from "./admin/catalogRouter.js";
import { adminClosuresRouter, adminWorkerHolidaysRouter } from "./admin/closuresRouter.js";
import { adminFinanceRouter } from "./admin/financeRouter.js";
import {
  adminBeautyPartiesRouter,
  adminGalleryRouter,
  adminNewsRouter,
  adminPromotionsRouter,
} from "./admin/marketingRouter.js";
import { adminNewslettersRouter } from "./admin/newslettersRouter.js";
import {
  adminCalendarsRouter,
  adminCentersRouter,
  adminEquipmentsRouter,
  adminProtocolsRouter,
  adminSettingsRouter,
} from "./admin/studioRouter.js";
import { adminHrRouter, adminWorkersRouter } from "./admin/workforceRouter.js";
import { publicProcedure, router } from "./trpc.js";

/** Dedicated tRPC router for the admin back-office app (`/trpc-admin`). */
export const adminRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-admin",
  })),
  auth: adminAuthRouter,
  closures: adminClosuresRouter,
  workers: adminWorkersRouter,
  workerHolidays: adminWorkerHolidaysRouter,
  hr: adminHrRouter,
  settings: adminSettingsRouter,
  centers: adminCentersRouter,
  equipments: adminEquipmentsRouter,
  processes: adminProtocolsRouter,
  calendars: adminCalendarsRouter,
  treatments: adminTreatmentsRouter,
  products: adminProductsRouter,
  bonuses: adminBonusesRouter,
  beautyParties: adminBeautyPartiesRouter,
  promotions: adminPromotionsRouter,
  news: adminNewsRouter,
  finance: adminFinanceRouter,
  statistics: adminStatisticsRouter,
  dashboard: adminDashboardRouter,
  sessions: adminSessionsRouter,
  newsletters: adminNewslettersRouter,
  clients: adminClientsRouter,
  gallery: adminGalleryRouter,
});

export type AdminRouter = typeof adminRouter;
