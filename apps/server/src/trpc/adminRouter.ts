import {
  adminBenefitsInputSchema,
  adminClientPortfolioInputSchema,
  adminDeleteGalleryPhotoInputSchema,
  adminDeleteVatRuleInputSchema,
  adminDemandHeatmapInputSchema,
  adminExtractSupplierInvoiceAiInputSchema,
  adminFinancePeriodInputSchema,
  adminGenerateBillsInputSchema,
  adminHolidaySummaryInputSchema,
  adminHourBookInputSchema,
  adminListSupplierInvoicesInputSchema,
  adminQuarterPreviewInputSchema,
  adminReconcileGroupInputSchema,
  adminStatisticsOverviewInputSchema,
  adminSyncEmailInvoicesInputSchema,
  adminUnlinkReconciliationPairInputSchema,
  adminUpdateBbvaEntryTaxInputSchema,
  adminUpdateGalleryPhotoInputSchema,
  adminUpdateQuarterTaxSettingsInputSchema,
  adminUpdateSupplierInvoiceInputSchema,
  adminUpsertVatRuleInputSchema,
  adminWorktimeSummaryInputSchema,
  apiError,
  cancelNewsletterCampaignInputSchema,
  cloneAdminCalendarInputSchema,
  createAdminBeautyPartyInputSchema,
  createAdminBonusInputSchema,
  createAdminCalendarInputSchema,
  createAdminEquipmentInputSchema,
  createAdminNewsInputSchema,
  createAdminProcessInputSchema,
  createAdminProductInputSchema,
  createAdminPromotionInputSchema,
  createAdminTreatmentInputSchema,
  createAdminWorkerInputSchema,
  createCenterClosureInputSchema,
  createNewsletterCampaignInputSchema,
  createWorkerAbsenceInputSchema,
  createWorkerHolidayInputSchema,
  deleteAdminBeautyPartyInputSchema,
  deleteAdminBonusInputSchema,
  deleteAdminCalendarInputSchema,
  deleteAdminEquipmentInputSchema,
  deleteAdminNewsInputSchema,
  deleteAdminProcessInputSchema,
  deleteAdminProductInputSchema,
  deleteAdminPromotionInputSchema,
  deleteAdminTreatmentInputSchema,
  deleteAdminWorkerInputSchema,
  deleteClosureInputSchema,
  deleteWorkerHolidayInputSchema,
  extractClientIp,
  listAdminDesktopSessionsInputSchema,
  newsletterAudienceFilterSchema,
  revokeAdminDesktopSessionInputSchema,
  revokeBulkAdminDesktopSessionsInputSchema,
  sendTestNewsletterInputSchema,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  importLegacyWorkerHolidaysInputSchema,
  initializeYearHolidaysInputSchema,
  listAdminClosuresInputSchema,
  listAdminWorkersInputSchema,
  listWorkerHolidaysInputSchema,
  unwrapOrThrowTRPC,
  updateAdminBeautyPartyInputSchema,
  updateAdminBonusInputSchema,
  updateAdminCalendarInputSchema,
  updateAdminCalendarWorkerOrderInputSchema,
  updateAdminCenterInputSchema,
  updateAdminEquipmentInputSchema,
  updateAdminNewsInputSchema,
  updateAdminProcessInputSchema,
  updateAdminProductInputSchema,
  updateAdminPromotionInputSchema,
  updateAdminSettingsInputSchema,
  updateAdminTreatmentInputSchema,
  updateAdminWorkerInputSchema,
  updateHolidayStatusInputSchema,
  updateWorkerHolidayInputSchema,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import {
  deleteAdminVatRule,
  generateAdminQuarterBills,
  getAdminBenefitsPreview,
  getAdminQuarterPreview,
  listAdminBbvaEntries,
  listAdminVatRules,
  reclassifyAdminBbvaEntries,
  updateAdminBbvaEntryTax,
  updateAdminQuarterTaxSettings,
  upsertAdminVatRule,
} from "../repositories/adminFinance.js";
import {
  extractSupplierInvoiceWithAi,
  getEmailSyncStatus,
  listSupplierInvoices,
  syncEmailInvoices,
  updateSupplierInvoice,
} from "../repositories/emailInvoiceSync.js";
import {
  getAdminReconciliationOverview,
  reconcileBbvaInvoiceGroup,
  unlinkBbvaInvoicePair,
} from "../repositories/bbvaReconciliation.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import {
  isHttpsRequest,
  resolveCookieDomain,
  serializeClearDesktopSessionCookie,
  serializeDesktopSessionCookie,
} from "../auth/desktopSessionCookie.js";
import {
  createAdminBeautyParty,
  listAdminBeautyParties,
  softDeleteAdminBeautyParty,
  updateAdminBeautyParty,
} from "../repositories/adminBeautyParties.js";
import {
  createAdminBonus,
  listAdminBonuses,
  softDeleteAdminBonus,
  updateAdminBonus,
} from "../repositories/adminBonuses.js";
import {
  cloneAdminCalendar,
  createAdminCalendar,
  deleteAdminCalendar,
  listAdminCalendars,
  updateAdminCalendar,
  updateAdminCalendarWorkerOrder,
} from "../repositories/adminCalendars.js";
import { listAdminCenters, updateAdminCenter } from "../repositories/adminCenters.js";
import {
  createAdminEquipment,
  listAdminEquipments,
  softDeleteAdminEquipment,
  updateAdminEquipment,
} from "../repositories/adminEquipments.js";
import {
  createAdminNews,
  listAdminNews,
  softDeleteAdminNews,
  updateAdminNews,
} from "../repositories/adminNews.js";
import {
  createAdminProcess,
  listAdminProcesses,
  softDeleteAdminProcess,
  updateAdminProcess,
} from "../repositories/adminProcesses.js";
import {
  createAdminProduct,
  listAdminProducts,
  softDeleteAdminProduct,
  updateAdminProduct,
} from "../repositories/adminProducts.js";
import {
  createAdminPromotion,
  listAdminPromotions,
  softDeleteAdminPromotion,
  updateAdminPromotion,
} from "../repositories/adminPromotions.js";
import {
  createAdminTreatment,
  listAdminTreatments,
  softDeleteAdminTreatment,
  updateAdminTreatment,
} from "../repositories/adminTreatments.js";
import {
  createCenterClosures,
  createWorkerAbsence,
  deleteAdminClosure,
  listAdminClosures,
  updateHolidayStatus,
} from "../repositories/adminClosures.js";
import {
  getAdminHolidaySummary,
  getAdminHourBook,
  getAdminWorktimeSummary,
} from "../repositories/adminHr.js";
import {
  getAdminDemandHeatmap,
  getAdminStatisticsOverview,
} from "../repositories/adminStatistics.js";
import { getAdminDashboardOverview } from "../repositories/adminDashboard.js";
import { getAdminSettings, updateAdminSettings } from "../repositories/adminSettings.js";
import {
  createWorkerHoliday,
  deleteWorkerHoliday,
  importLegacyWorkerHolidays,
  initializeYearHolidays,
  listWorkerHolidays,
  updateWorkerHoliday,
} from "../repositories/adminWorkerHolidays.js";
import {
  createAdminWorker,
  listAdminWorkers,
  softDeleteAdminWorker,
  updateAdminWorker,
} from "../repositories/adminWorkers.js";
import { processNewsletterQueue } from "../jobs/newsletterQueue.js";
import { getAdminClientPortfolio } from "../repositories/adminClients.js";
import {
  buildGalleryFtpDeleteConfig,
  deleteAdminGalleryPhoto,
  listAdminGalleryPhotos,
  updateAdminGalleryPhoto,
} from "../repositories/galleryPhotos.js";
import {
  cancelNewsletterCampaign,
  createNewsletterCampaign,
  estimateNewsletterAudience,
  listNewsletterCampaigns,
  sendTestNewsletterEmail,
} from "../repositories/adminNewsletters.js";
import {
  findDesktopAdminUserById,
  listDesktopAdminUsers,
  listDesktopSessions,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  revokeDesktopSession,
  revokeDesktopSessionsBulk,
  verifyDesktopOtp,
} from "../repositories/desktopAuth.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopAdminProcedure, publicProcedure, router } from "./trpc.js";

/** Dedicated tRPC router for the admin back-office app (`/trpc-admin`). */
export const adminRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-admin",
  })),
  auth: router({
    accounts: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "accounts",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listDesktopAdminUsers(mongodb, ctx.webmasterEmail),
                "Failed to load admin accounts",
              ),
          })
          .run()
          .map(({ accounts }) => accounts.filter((account) => account.kind === "admin")),
      );
    }),
    me: publicProcedure.query(({ ctx }): Promise<DesktopAuthMeResponse> => {
      const desktopSession = ctx.desktopSession;
      if (!desktopSession || desktopSession.kind !== "admin") {
        return Promise.resolve({
          authenticated: false,
          user: null,
        });
      }

      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "adminUser",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                resolveActiveDesktopSessionUser(mongodb, desktopSession, {
                  webmasterEmail: ctx.webmasterEmail,
                }),
                "Failed to resolve admin user",
              ),
          })
          .run()
          .map(({ adminUser }) => {
            if (!adminUser || adminUser.kind !== "admin") {
              return { authenticated: false, user: null };
            }
            return { authenticated: true, user: adminUser };
          }),
      );
    }),
    logout: desktopAdminProcedure.mutation(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "logout",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSession(mongodb, ctx.desktopSession.sid).then(() => ({
                  loggedOut: true as const,
                })),
                "Failed to revoke admin session",
              ),
          })
          .run()
          .map(({ logout }) => {
            ctx.resHeaders?.append(
              "set-cookie",
              serializeClearDesktopSessionCookie("admin", {
                secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
                domain: resolveCookieDomain(),
              }),
            );
            return logout;
          }),
      );
    }),
    requestOtp: publicProcedure.input(desktopRequestOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "adminAccount",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDesktopAdminUserById(mongodb, input.userId, ctx.webmasterEmail),
                "Failed to verify admin account",
              ).andThen((user) => {
                if (!user || user.kind !== "admin") {
                  return errAsync(
                    apiError({
                      code: "FORBIDDEN",
                      message: "Admin account required",
                      service: "admin-auth",
                    }),
                  );
                }
                return requestDesktopOtp(mongodb, input.userId, {
                  mailer: ctx.mailer,
                  webmasterEmail: ctx.webmasterEmail,
                  isProduction: ctx.isProduction,
                  otpSecret: ctx.authSecret,
                });
              }),
          })
          .run()
          .map(({ adminAccount }) => adminAccount),
      );
    }),
    verifyOtp: publicProcedure.input(desktopVerifyOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "otpVerify",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                findDesktopAdminUserById(mongodb, input.userId, ctx.webmasterEmail),
                "Failed to verify admin account",
              ).andThen((user) => {
                if (!user || user.kind !== "admin") {
                  return errAsync(
                    apiError({
                      code: "FORBIDDEN",
                      message: "Admin account required",
                      service: "admin-auth",
                    }),
                  );
                }
                return verifyDesktopOtp(mongodb, input, {
                  tokenService:
                    ctx.desktopSessionTokens ?? createDesktopSessionTokenService(ctx.authSecret),
                  webmasterEmail: ctx.webmasterEmail,
                  otpSecret: ctx.authSecret,
                  ip: extractClientIp(ctx.headers, ""),
                  userAgent: ctx.headers.get("user-agent") ?? undefined,
                });
              }),
          })
          .run()
          .map(({ otpVerify }) => {
            ctx.resHeaders?.append(
              "set-cookie",
              serializeDesktopSessionCookie("admin", otpVerify.token, {
                secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
                domain: resolveCookieDomain(),
              }),
            );
            return otpVerify;
          }),
      );
    }),
  }),
  closures: router({
    list: desktopAdminProcedure.input(listAdminClosuresInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "closuresList",
            execute: ({ mongodb }) =>
              fromMongoPromise(listAdminClosures(mongodb, input), "Failed to load closures"),
          })
          .run()
          .map(({ closuresList }) => closuresList),
      );
    }),
    createCenter: desktopAdminProcedure
      .input(createCenterClosureInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createdClosures",
              execute: ({ mongodb }) => createCenterClosures(mongodb, input),
            })
            .run()
            .map(({ createdClosures }) => createdClosures),
        );
      }),
    createWorkerAbsence: desktopAdminProcedure
      .input(createWorkerAbsenceInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createdAbsence",
              execute: ({ mongodb }) => createWorkerAbsence(mongodb, input),
            })
            .run()
            .map(({ createdAbsence }) => createdAbsence),
        );
      }),
    updateStatus: desktopAdminProcedure
      .input(updateHolidayStatusInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updatedClosure",
              execute: ({ mongodb }) => updateHolidayStatus(mongodb, input, { mailer: ctx.mailer }),
            })
            .run()
            .map(({ updatedClosure }) => updatedClosure),
        );
      }),
    delete: desktopAdminProcedure.input(deleteClosureInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedClosure",
            execute: ({ mongodb }) => deleteAdminClosure(mongodb, input.id),
          })
          .run()
          .map(({ deletedClosure }) => deletedClosure),
      );
    }),
  }),
  workers: router({
    list: desktopAdminProcedure.input(listAdminWorkersInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "workersList",
            execute: ({ mongodb }) =>
              fromMongoPromise(listAdminWorkers(mongodb, input), "Failed to load workers"),
          })
          .run()
          .map(({ workersList }) => workersList),
      );
    }),
    create: desktopAdminProcedure.input(createAdminWorkerInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createdWorker",
            execute: ({ mongodb }) => createAdminWorker(mongodb, input),
          })
          .run()
          .map(({ createdWorker }) => createdWorker),
      );
    }),
    update: desktopAdminProcedure.input(updateAdminWorkerInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updatedWorker",
            execute: ({ mongodb }) => updateAdminWorker(mongodb, input),
          })
          .run()
          .map(({ updatedWorker }) => updatedWorker),
      );
    }),
    delete: desktopAdminProcedure.input(deleteAdminWorkerInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deletedWorker",
            execute: ({ mongodb }) => softDeleteAdminWorker(mongodb, input.id),
          })
          .run()
          .map(({ deletedWorker }) => deletedWorker),
      );
    }),
  }),
  workerHolidays: router({
    list: desktopAdminProcedure.input(listWorkerHolidaysInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "workerHolidaysList",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listWorkerHolidays(mongodb, input),
                "Failed to load worker holiday entries",
              ),
          })
          .run()
          .map(({ workerHolidaysList }) => workerHolidaysList),
      );
    }),
    create: desktopAdminProcedure
      .input(createWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createdWorkerHolidays",
              execute: ({ mongodb, desktopUser }) =>
                createWorkerHoliday(mongodb, input, { createdBy: desktopUser.id }),
            })
            .run()
            .map(({ createdWorkerHolidays }) => createdWorkerHolidays),
        );
      }),
    update: desktopAdminProcedure
      .input(updateWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updatedWorkerHoliday",
              execute: ({ mongodb }) => updateWorkerHoliday(mongodb, input),
            })
            .run()
            .map(({ updatedWorkerHoliday }) => updatedWorkerHoliday),
        );
      }),
    delete: desktopAdminProcedure
      .input(deleteWorkerHolidayInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deletedWorkerHoliday",
              execute: ({ mongodb }) => deleteWorkerHoliday(mongodb, input.id),
            })
            .run()
            .map(({ deletedWorkerHoliday }) => deletedWorkerHoliday),
        );
      }),
    importLegacy: desktopAdminProcedure
      .input(importLegacyWorkerHolidaysInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "importedLegacy",
              execute: ({ mongodb, desktopUser }) =>
                fromMongoPromise(
                  importLegacyWorkerHolidays(mongodb, {
                    year: input.year,
                    createdBy: desktopUser.id,
                  }),
                  "Failed to import legacy worker holidays",
                ),
            })
            .run()
            .map(({ importedLegacy }) => importedLegacy),
        );
      }),
    initializeYear: desktopAdminProcedure
      .input(initializeYearHolidaysInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "initializedYear",
              execute: ({ mongodb, desktopUser }) =>
                initializeYearHolidays(mongodb, input, { createdBy: desktopUser.id }),
            })
            .run()
            .map(({ initializedYear }) => initializedYear),
        );
      }),
  }),
  hr: router({
    holidaySummary: desktopAdminProcedure
      .input(adminHolidaySummaryInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "holidaySummary",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  getAdminHolidaySummary(mongodb, input),
                  "Failed to load holiday summary",
                ),
            })
            .run()
            .map(({ holidaySummary }) => holidaySummary),
        );
      }),
    worktimeSummary: desktopAdminProcedure
      .input(adminWorktimeSummaryInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "worktimeSummary",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  getAdminWorktimeSummary(mongodb, input),
                  "Failed to load worktime summary",
                ),
            })
            .run()
            .map(({ worktimeSummary }) => worktimeSummary),
        );
      }),
    hourBook: desktopAdminProcedure.input(adminHourBookInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "hourBook",
            execute: ({ mongodb }) =>
              fromMongoPromise(getAdminHourBook(mongodb, input), "Failed to load hour book"),
          })
          .run()
          .map(({ hourBook }) => hourBook),
      );
    }),
  }),
  settings: router({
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
    update: desktopAdminProcedure
      .input(updateAdminSettingsInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  centers: router({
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
  }),
  equipments: router({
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
  }),
  processes: router({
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
    create: desktopAdminProcedure
      .input(createAdminProcessInputSchema)
      .mutation(({ ctx, input }) => {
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
    update: desktopAdminProcedure
      .input(updateAdminProcessInputSchema)
      .mutation(({ ctx, input }) => {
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
    delete: desktopAdminProcedure
      .input(deleteAdminProcessInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  calendars: router({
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
    create: desktopAdminProcedure
      .input(createAdminCalendarInputSchema)
      .mutation(({ ctx, input }) => {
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
    update: desktopAdminProcedure
      .input(updateAdminCalendarInputSchema)
      .mutation(({ ctx, input }) => {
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
    delete: desktopAdminProcedure
      .input(deleteAdminCalendarInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  treatments: router({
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
  }),
  products: router({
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
    create: desktopAdminProcedure
      .input(createAdminProductInputSchema)
      .mutation(({ ctx, input }) => {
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
    update: desktopAdminProcedure
      .input(updateAdminProductInputSchema)
      .mutation(({ ctx, input }) => {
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
    delete: desktopAdminProcedure
      .input(deleteAdminProductInputSchema)
      .mutation(({ ctx, input }) => {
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
  }),
  bonuses: router({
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
  }),
  beautyParties: router({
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
  }),
  promotions: router({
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
  }),
  news: router({
    list: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "news",
            execute: ({ mongodb }) =>
              fromMongoPromise(listAdminNews(mongodb), "Failed to load news"),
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
  }),
  finance: router({
    bbvaList: desktopAdminProcedure.input(adminFinancePeriodInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "bbvaList",
            execute: ({ mongodb }) => listAdminBbvaEntries(mongodb, input),
          })
          .run()
          .map(({ bbvaList }) => bbvaList),
      );
    }),
    quarterPreview: desktopAdminProcedure
      .input(adminQuarterPreviewInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "quarterPreview",
              execute: ({ mongodb }) => getAdminQuarterPreview(mongodb, input),
            })
            .run()
            .map(({ quarterPreview }) => quarterPreview),
        );
      }),
    updateBbvaTax: desktopAdminProcedure
      .input(adminUpdateBbvaEntryTaxInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updatedBbva",
              execute: ({ mongodb }) => updateAdminBbvaEntryTax(mongodb, input),
            })
            .run()
            .map(({ updatedBbva }) => updatedBbva),
        );
      }),
    reclassifyBbva: desktopAdminProcedure
      .input(adminFinancePeriodInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "reclassified",
              execute: ({ mongodb }) => reclassifyAdminBbvaEntries(mongodb, input),
            })
            .run()
            .map(({ reclassified }) => reclassified),
        );
      }),
    vatRulesList: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "vatRules",
            execute: ({ mongodb }) => listAdminVatRules(mongodb),
          })
          .run()
          .map(({ vatRules }) => vatRules),
      );
    }),
    upsertVatRule: desktopAdminProcedure
      .input(adminUpsertVatRuleInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "vatRule",
              execute: ({ mongodb }) => upsertAdminVatRule(mongodb, input),
            })
            .run()
            .map(({ vatRule }) => vatRule),
        );
      }),
    deleteVatRule: desktopAdminProcedure
      .input(adminDeleteVatRuleInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleted",
              execute: ({ mongodb }) => deleteAdminVatRule(mongodb, input),
            })
            .run()
            .map(({ deleted }) => deleted),
        );
      }),
    updateQuarterTaxSettings: desktopAdminProcedure
      .input(adminUpdateQuarterTaxSettingsInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "quarterTaxSettings",
              execute: ({ mongodb }) => updateAdminQuarterTaxSettings(mongodb, input),
            })
            .run()
            .map(({ quarterTaxSettings }) => quarterTaxSettings),
        );
      }),
    generateBills: desktopAdminProcedure
      .input(adminGenerateBillsInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "generatedBills",
              execute: ({ mongodb }) => generateAdminQuarterBills(mongodb, input),
            })
            .run()
            .map(({ generatedBills }) => generatedBills),
        );
      }),
    benefitsPreview: desktopAdminProcedure
      .input(adminBenefitsInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "benefitsPreview",
              execute: ({ mongodb }) => getAdminBenefitsPreview(mongodb, input),
            })
            .run()
            .map(({ benefitsPreview }) => benefitsPreview),
        );
      }),
    emailSyncStatus: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "emailSyncStatus",
            execute: ({ mongodb }) => getEmailSyncStatus(mongodb, ctx.emailInvoices),
          })
          .run()
          .map(({ emailSyncStatus }) => emailSyncStatus),
      );
    }),
    syncEmailInvoices: desktopAdminProcedure
      .input(adminSyncEmailInvoicesInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "syncEmailInvoices",
              execute: ({ mongodb }) => syncEmailInvoices(mongodb, input, ctx.emailInvoices),
            })
            .run()
            .map(({ syncEmailInvoices }) => syncEmailInvoices),
        );
      }),
    listSupplierInvoices: desktopAdminProcedure
      .input(adminListSupplierInvoicesInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "supplierInvoices",
              execute: ({ mongodb }) => listSupplierInvoices(mongodb, input),
            })
            .run()
            .map(({ supplierInvoices }) => supplierInvoices),
        );
      }),
    updateSupplierInvoice: desktopAdminProcedure
      .input(adminUpdateSupplierInvoiceInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updatedSupplierInvoice",
              execute: ({ mongodb }) => updateSupplierInvoice(mongodb, input),
            })
            .run()
            .map(({ updatedSupplierInvoice }) => updatedSupplierInvoice),
        );
      }),
    extractSupplierInvoiceWithAi: desktopAdminProcedure
      .input(adminExtractSupplierInvoiceAiInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "extractedSupplierInvoice",
              execute: ({ mongodb }) =>
                extractSupplierInvoiceWithAi(mongodb, input.id, ctx.emailInvoices),
            })
            .run()
            .map(({ extractedSupplierInvoice }) => extractedSupplierInvoice),
        );
      }),
    reconciliationOverview: desktopAdminProcedure
      .input(adminFinancePeriodInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "reconciliationOverview",
              execute: ({ mongodb }) => getAdminReconciliationOverview(mongodb, input),
            })
            .run()
            .map(({ reconciliationOverview }) => reconciliationOverview),
        );
      }),
    reconcileGroup: desktopAdminProcedure
      .input(adminReconcileGroupInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "reconciledGroup",
              execute: ({ mongodb }) => reconcileBbvaInvoiceGroup(mongodb, input),
            })
            .run()
            .map(({ reconciledGroup }) => reconciledGroup),
        );
      }),
    unlinkReconciliationPair: desktopAdminProcedure
      .input(adminUnlinkReconciliationPairInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "unlinkedPair",
              execute: ({ mongodb }) => unlinkBbvaInvoicePair(mongodb, input),
            })
            .run()
            .map(({ unlinkedPair }) => unlinkedPair),
        );
      }),
  }),
  statistics: router({
    overview: desktopAdminProcedure
      .input(adminStatisticsOverviewInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "statisticsOverview",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  getAdminStatisticsOverview(mongodb, input),
                  "Failed to load statistics overview",
                ),
            })
            .run()
            .map(({ statisticsOverview }) => statisticsOverview),
        );
      }),
    demandHeatmap: desktopAdminProcedure
      .input(adminDemandHeatmapInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "demandHeatmap",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  getAdminDemandHeatmap(mongodb, input),
                  "Failed to load demand heatmap",
                ),
            })
            .run()
            .map(({ demandHeatmap }) => demandHeatmap),
        );
      }),
  }),
  dashboard: router({
    overview: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "dashboardOverview",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminDashboardOverview(mongodb),
                "Failed to load dashboard overview",
              ),
          })
          .run()
          .map(({ dashboardOverview }) => dashboardOverview),
      );
    }),
  }),
  sessions: router({
    list: desktopAdminProcedure
      .input(listAdminDesktopSessionsInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "sessionsList",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  listDesktopSessions(mongodb, {
                    currentSid: ctx.desktopSession?.sid ?? null,
                    status: input?.status ?? "active",
                    kind: input?.kind,
                    webmasterEmail: ctx.webmasterEmail,
                  }),
                  "Failed to load desktop sessions",
                ),
            })
            .run()
            .map(({ sessionsList }) => sessionsList),
        );
      }),
    revoke: desktopAdminProcedure
      .input(revokeAdminDesktopSessionInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "revokeSession",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  revokeDesktopSession(mongodb, input.sid),
                  "Failed to revoke session",
                ),
            })
            .run()
            .map(() => ({ revoked: true as const })),
        );
      }),
    revokeBulk: desktopAdminProcedure
      .input(revokeBulkAdminDesktopSessionsInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "revokeBulk",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  revokeDesktopSessionsBulk(mongodb, {
                    userId: input.userId,
                    kind: input.kind,
                    exceptSid: input.exceptCurrent ? (ctx.desktopSession?.sid ?? null) : null,
                  }),
                  "Failed to revoke sessions",
                ),
            })
            .run()
            .map(({ revokeBulk }) => ({ revokedCount: revokeBulk })),
        );
      }),
  }),
  newsletters: router({
    estimateAudience: desktopAdminProcedure
      .input(newsletterAudienceFilterSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "estimateAudience",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  estimateNewsletterAudience(mongodb, input, {
                    dailyLimit: ctx.newsletterDailyLimit ?? 285,
                    brevo: ctx.brevo,
                  }),
                  "Failed to estimate newsletter audience",
                ),
            })
            .run()
            .map(({ estimateAudience }) => estimateAudience),
        );
      }),
    list: desktopAdminProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "campaignsList",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listNewsletterCampaigns(mongodb, {
                  dailyLimit: ctx.newsletterDailyLimit ?? 285,
                  brevo: ctx.brevo,
                }),
                "Failed to list newsletter campaigns",
              ),
          })
          .run()
          .map(({ campaignsList }) => campaignsList),
      );
    }),
    create: desktopAdminProcedure
      .input(createNewsletterCampaignInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createCampaign",
              execute: ({ mongodb, desktopUser }) =>
                createNewsletterCampaign(mongodb, input, {
                  createdBy: desktopUser.name,
                }),
            })
            .run()
            .map(({ createCampaign }) => createCampaign),
        );
      }),
    sendTest: desktopAdminProcedure
      .input(sendTestNewsletterInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "sendTest",
              execute: () =>
                fromMongoPromise(
                  sendTestNewsletterEmail(input, {
                    brevo: ctx.brevo,
                    mailer: ctx.mailer,
                    newsletterTokens: ctx.newsletterTokens,
                    webOrigin: ctx.webOrigin ?? "https://inandoutbelleza.es",
                    apiOrigin: ctx.apiOrigin,
                  }),
                  "Failed to send test newsletter email",
                ),
            })
            .run()
            .map(({ sendTest }) => sendTest),
        );
      }),
    cancel: desktopAdminProcedure
      .input(cancelNewsletterCampaignInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "cancelCampaign",
              execute: ({ mongodb }) => cancelNewsletterCampaign(mongodb, input.id),
            })
            .run()
            .map(({ cancelCampaign }) => cancelCampaign),
        );
      }),
    processNow: desktopAdminProcedure.mutation(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "processQueue",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                processNewsletterQueue({
                  db: mongodb,
                  mailer: ctx.mailer,
                  brevo: ctx.brevo,
                  newsletterTokens: ctx.newsletterTokens,
                  webOrigin: ctx.webOrigin ?? "https://inandoutbelleza.es",
                  apiOrigin: ctx.apiOrigin,
                  dailyLimit: ctx.newsletterDailyLimit ?? 285,
                }),
                "Failed to process newsletter queue",
              ),
          })
          .run()
          .map(({ processQueue }) => processQueue),
      );
    }),
  }),
  clients: router({
    portfolio: desktopAdminProcedure
      .input(adminClientPortfolioInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientPortfolio",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  getAdminClientPortfolio(mongodb, input),
                  "Failed to load client portfolio statistics",
                ),
            })
            .run()
            .map(({ clientPortfolio }) => clientPortfolio),
        );
      }),
  }),
  gallery: router({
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
  }),
});

export type AdminRouter = typeof adminRouter;
