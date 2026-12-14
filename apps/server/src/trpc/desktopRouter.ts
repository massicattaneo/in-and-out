import {
  apiError,
  desktopBookingByIdInputSchema,
  desktopBookingCreateInputSchema,
  desktopBookingDeleteInputSchema,
  desktopBookingExceptionInputSchema,
  desktopBookingsDayInputSchema,
  desktopBookingUpdateInputSchema,
  desktopBonusCompletePayInputSchema,
  desktopBonusDeleteInputSchema,
  desktopBonusReactivateSessionInputSchema,
  desktopBonusSessionMutationInputSchema,
  desktopBonusUseCreditInputSchema,
  desktopCashCreateInputSchema,
  desktopCashDayInputSchema,
  desktopCashDeleteInputSchema,
  desktopCashDepositInputSchema,
  desktopCashUpdateInputSchema,
  desktopClientBillDaysInputSchema,
  desktopClientCommunicationsInputSchema,
  desktopClientCreateInputSchema,
  desktopClientDeleteInputSchema,
  desktopClientDetailInputSchema,
  desktopClientPurchaseCartInputSchema,
  desktopClientSellBonusInputSchema,
  desktopClientUpdateInputSchema,
  desktopClientsPageInputSchema,
  desktopConvertOnlineGiftInputSchema,
  desktopMarkOrderProductsSentInputSchema,
  desktopOrderCartItemActionInputSchema,
  extractClientIp,
  desktopOrderGiftToClientInputSchema,
  desktopOrderTreatmentActionInputSchema,
  desktopPreviewCommunicationInputSchema,
  desktopResolveQrInputSchema,
  desktopSaveClientBillInputSchema,
  desktopSendClientBillEmailInputSchema,
  desktopSendCommunicationInputSchema,
  desktopUseOnlineGiftInputSchema,
  desktopRequestOtpInputSchema,
  desktopVerifyOtpInputSchema,
  unwrapOrThrowTRPC,
  type DesktopAuthMeResponse,
} from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import {
  isHttpsRequest,
  resolveCookieDomain,
  serializeClearDesktopSessionCookie,
  serializeDesktopSessionCookie,
} from "../auth/desktopSessionCookie.js";
import { createBillTokenService } from "../pdf/billToken.js";
import {
  fetchDesktopClientBillDays,
  saveDesktopClientBill,
  sendDesktopClientBillEmail,
} from "../repositories/desktopBills.js";
import {
  listClientCommunications,
  renderClientCommunicationPreview,
  sendClientCommunication,
} from "../repositories/desktopCommunications.js";
import {
  buildDesktopCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../repositories/centers.js";
import {
  listDesktopAdminUsers,
  requestDesktopOtp,
  resolveActiveDesktopSessionUser,
  resolveDesktopAllowedCenters,
  revokeDesktopSession,
  verifyDesktopOtp,
} from "../repositories/desktopAuth.js";
import {
  createDesktopCashDeposit,
  createDesktopCashEntry,
  deleteDesktopCashEntry,
  fetchDesktopCashDay,
  updateDesktopCashEntry,
} from "../repositories/desktopCash.js";
import {
  completeDesktopBonusPayment,
  convertDesktopOrderBonusCard,
  convertDesktopOrderTreatmentsToBonus,
  deleteDesktopBonusWithCash,
  fetchDesktopCatalogFinder,
  fetchDesktopClientWorkspace,
  giftDesktopOrderItemToClient,
  markDesktopOrderProductSent,
  purchaseDesktopClientCart,
  reactivateDesktopBonusSession,
  sellDesktopClientBonus,
  useDesktopBonusCredit,
  useDesktopBonusSession,
  useDesktopOrderTreatment,
} from "../repositories/desktopClientWorkspace.js";
import {
  createDesktopClient,
  deleteDesktopClient,
  fetchDesktopClientById,
  fetchDesktopClientsPage,
  fetchDesktopTodayBookings,
  updateDesktopClient,
} from "../repositories/desktopClients.js";
import {
  createDesktopBooking,
  deleteDesktopBooking,
  fetchDesktopBookingById,
  fetchDesktopBookingsDay,
  fetchDesktopBookingsDayRevision,
  updateDesktopBooking,
  upsertDesktopCalendarException,
} from "../repositories/desktopBookings.js";
import {
  convertDesktopOnlineGiftToClientBonus,
  fetchDesktopPendingOnlineGifts,
  fetchDesktopPendingProductOrders,
  markDesktopOnlineGiftUsed,
  markDesktopOrderProductsSent,
  resolveDesktopQrCode,
} from "../repositories/desktopOrders.js";
import { buildDesktopWorkers, fetchActiveWorkers } from "../repositories/workers.js";
import { fromMongoPromise } from "./helpers.js";
import { desktopCenterProcedure, desktopStaffProcedure, publicProcedure, router } from "./trpc.js";

/**
 * Separate tRPC router dedicated to the beauty center desktop application (`apps/desktop`).
 * Mounted independently at `/trpc-desktop` with OTP-only staff authentication mirroring legacy `serverInfo.ts`.
 */
export const desktopRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-desktop",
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
                "Failed to load desktop accounts",
              ),
          })
          .run()
          .map(({ accounts }) => accounts),
      );
    }),
    me: publicProcedure.query(({ ctx }): Promise<DesktopAuthMeResponse> => {
      const desktopSession = ctx.desktopSession;
      if (!desktopSession) {
        return Promise.resolve({
          authenticated: false,
          user: null,
        });
      }

      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "desktopUser",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                resolveActiveDesktopSessionUser(mongodb, desktopSession, {
                  webmasterEmail: ctx.webmasterEmail,
                }),
                "Failed to resolve desktop user",
              ),
          })
          .run()
          .map(({ desktopUser }) => ({
            authenticated: Boolean(desktopUser),
            user: desktopUser,
          })),
      );
    }),
    logout: desktopStaffProcedure.mutation(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "logout",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                revokeDesktopSession(mongodb, ctx.desktopSession.sid).then(() => ({
                  loggedOut: true as const,
                })),
                "Failed to revoke desktop session",
              ),
          })
          .run()
          .map(({ logout }) => {
            ctx.resHeaders?.append(
              "set-cookie",
              serializeClearDesktopSessionCookie(ctx.desktopSession.kind, {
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
            name: "otpRequest",
            execute: ({ mongodb }) =>
              requestDesktopOtp(mongodb, input.userId, {
                mailer: ctx.mailer,
                webmasterEmail: ctx.webmasterEmail,
                isProduction: ctx.isProduction,
                otpSecret: ctx.authSecret,
              }),
          })
          .run()
          .map(({ otpRequest }) => otpRequest),
      );
    }),
    verifyOtp: publicProcedure.input(desktopVerifyOtpInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "otpVerify",
            execute: ({ mongodb }) =>
              verifyDesktopOtp(mongodb, input, {
                tokenService:
                  ctx.desktopSessionTokens ?? createDesktopSessionTokenService(ctx.authSecret),
                webmasterEmail: ctx.webmasterEmail,
                otpSecret: ctx.authSecret,
                ip: extractClientIp(ctx.headers, ""),
                userAgent: ctx.headers.get("user-agent") ?? undefined,
              }),
          })
          .run()
          .map(({ otpVerify }) => {
            ctx.resHeaders?.append(
              "set-cookie",
              serializeDesktopSessionCookie(otpVerify.user.kind, otpVerify.token, {
                secure: isHttpsRequest(ctx.headers, ctx.requestUrl),
                domain: resolveCookieDomain(),
              }),
            );
            return otpVerify;
          }),
      );
    }),
  }),
  centers: router({
    list: desktopCenterProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "centers",
            parallel: true,
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchActivePhysicalCenters(mongodb),
                "Failed to load beauty centers",
              ),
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
            buildDesktopCenters(centers, weeklyHours, closures),
          ),
      );
    }),
  }),
  workers: router({
    list: desktopCenterProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "workers",
            execute: ({ mongodb }) =>
              fromMongoPromise(fetchActiveWorkers(mongodb), "Failed to load center workers"),
          })
          .run()
          .map(({ workers }) => buildDesktopWorkers(workers)),
      );
    }),
  }),
  clients: router({
    list: desktopCenterProcedure
      .input(desktopClientsPageInputSchema.optional())
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientsPage",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  fetchDesktopClientsPage(mongodb, {
                    offset: input?.offset,
                    limit: input?.limit,
                    search: input?.search,
                  }),
                  "Failed to load clients",
                ),
            })
            .run()
            .map(({ clientsPage }) => clientsPage),
        );
      }),
    byId: desktopCenterProcedure.input(desktopClientDetailInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientDetail",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchDesktopClientById(mongodb, input.id),
                "Failed to load client details",
              ).andThen((client) =>
                client
                  ? okAsync(client)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Cliente no encontrado",
                        service: "desktop-clients",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ clientDetail }) => clientDetail),
      );
    }),
    create: desktopCenterProcedure
      .input(desktopClientCreateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createClient",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopClient(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createClient }) => createClient),
        );
      }),
    update: desktopCenterProcedure
      .input(desktopClientUpdateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updateClient",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  updateDesktopClient(mongodb, input),
                  "Failed to update client details",
                ).andThen((client) =>
                  client
                    ? okAsync(client)
                    : errAsync(
                        apiError({
                          code: "NOT_FOUND",
                          message: "Cliente no encontrado",
                          service: "desktop-clients",
                        }),
                      ),
                ),
            })
            .run()
            .map(({ updateClient }) => updateClient),
        );
      }),
    delete: desktopCenterProcedure
      .input(desktopClientDeleteInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleteClient",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  deleteDesktopClient(mongodb, input.id),
                  "Failed to delete client",
                ).andThen((client) =>
                  client
                    ? okAsync(client)
                    : errAsync(
                        apiError({
                          code: "NOT_FOUND",
                          message: "Cliente no encontrado",
                          service: "desktop-clients",
                        }),
                      ),
                ),
            })
            .run()
            .map(({ deleteClient }) => deleteClient),
        );
      }),
    workspace: desktopCenterProcedure
      .input(desktopClientDetailInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientWorkspace",
              execute: ({ mongodb, desktopUser }) =>
                fromMongoPromise(
                  fetchDesktopClientWorkspace(mongodb, desktopUser, input.id),
                  "Failed to load client workspace",
                ).andThen((workspace) =>
                  workspace
                    ? okAsync(workspace)
                    : errAsync(
                        apiError({
                          code: "NOT_FOUND",
                          message: "Cliente no encontrado",
                          service: "desktop-clients",
                        }),
                      ),
                ),
            })
            .run()
            .map(({ clientWorkspace }) => clientWorkspace),
        );
      }),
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
    billDays: desktopCenterProcedure
      .input(desktopClientBillDaysInputSchema)
      .query(({ ctx, input }) => {
        const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientBillDays",
              execute: ({ mongodb }) =>
                fetchDesktopClientBillDays(mongodb, input.clientId, { billTokens }),
            })
            .run()
            .map(({ clientBillDays }) => clientBillDays),
        );
      }),
    saveBillInfo: desktopCenterProcedure
      .input(desktopSaveClientBillInputSchema)
      .mutation(({ ctx, input }) => {
        const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "saveClientBill",
              execute: ({ mongodb }) => saveDesktopClientBill(mongodb, input, { billTokens }),
            })
            .run()
            .map(({ saveClientBill }) => saveClientBill),
        );
      }),
    sendBillEmail: desktopCenterProcedure
      .input(desktopSendClientBillEmailInputSchema)
      .mutation(({ ctx, input }) => {
        const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "sendClientBillEmail",
              execute: ({ mongodb }) =>
                sendDesktopClientBillEmail(mongodb, input, {
                  billTokens,
                  mailer: ctx.mailer,
                  apiOrigin: ctx.apiOrigin,
                  webOrigin: ctx.webOrigin,
                }),
            })
            .run()
            .map(({ sendClientBillEmail }) => sendClientBillEmail),
        );
      }),
    communications: desktopCenterProcedure
      .input(desktopClientCommunicationsInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "clientCommunications",
              execute: ({ mongodb }) => listClientCommunications(mongodb, input.clientId),
            })
            .run()
            .map(({ clientCommunications }) => clientCommunications),
        );
      }),
    previewCommunication: desktopCenterProcedure
      .input(desktopPreviewCommunicationInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "previewCommunication",
              execute: ({ mongodb }) => renderClientCommunicationPreview(mongodb, input),
            })
            .run()
            .map(({ previewCommunication }) => previewCommunication),
        );
      }),
    sendCommunication: desktopCenterProcedure
      .input(desktopSendCommunicationInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "sendCommunication",
              execute: ({ mongodb }) =>
                sendClientCommunication(mongodb, input, {
                  mailer: ctx.mailer,
                }),
            })
            .run()
            .map(({ sendCommunication }) => sendCommunication),
        );
      }),
  }),
  bookings: router({
    today: desktopCenterProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "todayBookings",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                fetchDesktopTodayBookings(mongodb, {
                  allowedCenters: resolveDesktopAllowedCenters(desktopUser),
                }),
                "Failed to load today's bookings",
              ),
          })
          .run()
          .map(({ todayBookings }) => todayBookings),
      );
    }),
    day: desktopCenterProcedure
      .input(desktopBookingsDayInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "bookingsDay",
              execute: ({ mongodb, desktopUser }) =>
                fromMongoPromise(
                  fetchDesktopBookingsDay(mongodb, desktopUser, input.date),
                  "Failed to load day bookings",
                ),
            })
            .run()
            .map(({ bookingsDay }) => bookingsDay),
        );
      }),
    dayRevision: desktopCenterProcedure
      .input(desktopBookingsDayInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "bookingsDayRevision",
              execute: ({ mongodb }) =>
                fromMongoPromise(
                  fetchDesktopBookingsDayRevision(mongodb, input.date),
                  "Failed to load day revision",
                ),
            })
            .run()
            .map(({ bookingsDayRevision }) => bookingsDayRevision),
        );
      }),
    byId: desktopCenterProcedure
      .input(desktopBookingByIdInputSchema)
      .query(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "bookingById",
              execute: ({ mongodb }) => fetchDesktopBookingById(mongodb, input),
            })
            .run()
            .map(({ bookingById }) => bookingById),
        );
      }),
    create: desktopCenterProcedure
      .input(desktopBookingCreateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createBooking",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopBooking(mongodb, desktopUser, input, {
                  mailer: ctx.mailer,
                }),
            })
            .run()
            .map(({ createBooking }) => createBooking),
        );
      }),
    update: desktopCenterProcedure
      .input(desktopBookingUpdateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updateBooking",
              execute: ({ mongodb, desktopUser }) =>
                updateDesktopBooking(mongodb, desktopUser, input),
            })
            .run()
            .map(({ updateBooking }) => updateBooking),
        );
      }),
    delete: desktopCenterProcedure
      .input(desktopBookingDeleteInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleteBooking",
              execute: ({ mongodb, desktopUser }) =>
                deleteDesktopBooking(mongodb, desktopUser, input),
            })
            .run()
            .map(({ deleteBooking }) => deleteBooking),
        );
      }),
    upsertException: desktopCenterProcedure
      .input(desktopBookingExceptionInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "upsertCalendarException",
              execute: ({ mongodb }) => upsertDesktopCalendarException(mongodb, input),
            })
            .run()
            .map(({ upsertCalendarException }) => upsertCalendarException),
        );
      }),
  }),
  cash: router({
    day: desktopCenterProcedure.input(desktopCashDayInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cashDay",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                fetchDesktopCashDay(mongodb, desktopUser, input.date),
                "Failed to load cash movements",
              ),
          })
          .run()
          .map(({ cashDay }) => cashDay),
      );
    }),
    create: desktopCenterProcedure
      .input(desktopCashCreateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createCash",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopCashEntry(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createCash }) => createCash),
        );
      }),
    createDeposit: desktopCenterProcedure
      .input(desktopCashDepositInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "createDeposit",
              execute: ({ mongodb, desktopUser }) =>
                createDesktopCashDeposit(mongodb, desktopUser, input),
            })
            .run()
            .map(({ createDeposit }) => createDeposit),
        );
      }),
    update: desktopCenterProcedure
      .input(desktopCashUpdateInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "updateCash",
              execute: ({ mongodb, desktopUser }) =>
                updateDesktopCashEntry(mongodb, desktopUser, input),
            })
            .run()
            .map(({ updateCash }) => updateCash),
        );
      }),
    delete: desktopCenterProcedure
      .input(desktopCashDeleteInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleteCash",
              execute: ({ mongodb, desktopUser }) =>
                deleteDesktopCashEntry(mongodb, desktopUser, input.id),
            })
            .run()
            .map(({ deleteCash }) => deleteCash),
        );
      }),
  }),
  orders: router({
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
    resolveQr: desktopCenterProcedure
      .input(desktopResolveQrInputSchema)
      .query(({ ctx, input }) => {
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
  }),
});

export type DesktopRouter = typeof desktopRouter;
