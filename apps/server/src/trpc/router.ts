import {
  apiError,
  bookingAvailabilityInputSchema,
  cancelBookingInputSchema,
  checkoutQuoteInputSchema,
  createBookingInputSchema,
  deleteCustomerAccountInputSchema,
  dismissFeedbackInputSchema,
  newsPageInputSchema,
  newsletterRequestUnsubscribeInputSchema,
  newsletterSubscribeInputSchema,
  newsletterTokenInputSchema,
  requestCustomerOrderInvoiceInputSchema,
  reviewsPageInputSchema,
  sabadellCheckoutConfigSchema,
  submitReviewInputSchema,
  unwrapOrThrowTRPC,
  updateCustomerProfileInputSchema,
  type AuthSessionUser,
} from "@in-and-out/domain";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { z } from "zod";
import { getActiveSeasonalAnimation } from "../repositories/adminSettings.js";
import {
  buildPublicBeautyParties,
  fetchActiveBeautyParties,
} from "../repositories/beautyParties.js";
import {
  cancelCustomerBooking,
  createCustomerBooking,
  fetchBookingAvailability,
} from "../repositories/booking.js";
import {
  buildPublicBonuses,
  fetchActiveBonusCards,
  fetchAllNonDeletedTreatments,
} from "../repositories/bonuses.js";
import {
  buildPublicCenters,
  deriveWeeklyHoursByCenter,
  fetchActivePhysicalCenters,
  fetchStudioClosures,
} from "../repositories/centers.js";
import {
  CheckoutError,
  computeAuthoritativeOrderQuote,
  fetchCheckoutSettings,
} from "../repositories/checkout.js";
import { createBillTokenService } from "../pdf/billToken.js";
import { PAYCOMET_JET_IFRAME_BASE_URL } from "../payments/sabadell.js";
import { createNewsletterTokenService } from "../newsletter/tokens.js";
import {
  deleteCustomerAccount,
  fetchCustomerAccountOverview,
  requestCustomerOrderInvoice,
  resolveAuthenticatedCustomer,
  updateCustomerProfile,
} from "../repositories/customerAccount.js";
import { fetchPublicGiftByOrderAndIndex } from "../repositories/gifts.js";
import { listPublicGalleryPhotos } from "../repositories/galleryPhotos.js";
import { findNewsBySlug, listHomeHighlights, listNewsPage } from "../repositories/highlights.js";
import {
  confirmNewsletterSubscription,
  fetchAuthenticatedNewsletterStatus,
  requestNewsletterUnsubscribe,
  subscribeToNewsletter,
  unsubscribeNewsletterWithToken,
} from "../repositories/newsletter.js";
import {
  buildBestSellingProducts,
  buildPublicProducts,
  fetchActiveProductPromotions,
  fetchActiveProducts,
  fetchTopSoldProductIds,
} from "../repositories/products.js";
import {
  dismissAppointmentFeedback,
  findPendingAppointmentFeedback,
  listPublicReviews,
  submitCustomerReview,
} from "../repositories/reviews.js";
import {
  buildMostRequestedTreatments,
  buildPublicTreatments,
  fetchActiveTreatmentPromotions,
  fetchActiveTreatments,
  fetchTopRequestedTreatmentIds,
} from "../repositories/treatments.js";
import { createAuthRouter, fromMongoPromise } from "./helpers.js";
import { protectedProcedure, publicProcedure, router } from "./trpc.js";

export const appRouter = router({
  auth: createAuthRouter(),
  account: router({
    overview: protectedProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "overview",
            execute: ({ mongodb, customer }) =>
              fromMongoPromise(
                fetchCustomerAccountOverview(mongodb, customer, {
                  orderReceiptTokens: ctx.orderReceiptTokens,
                  billTokens: ctx.billTokens ?? createBillTokenService(),
                }),
                "Failed to load customer account overview",
              ),
          })
          .run()
          .map(({ overview }) => overview),
      );
    }),
    updateProfile: protectedProcedure
      .input(updateCustomerProfileInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "profile",
              execute: ({ mongodb, customer }) =>
                fromMongoPromise(
                  updateCustomerProfile(mongodb, customer, input),
                  "Failed to update customer profile",
                ),
            })
            .run()
            .map(({ profile }) => profile),
        );
      }),
    requestOrderInvoice: protectedProcedure
      .input(requestCustomerOrderInvoiceInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "invoice",
              execute: ({ mongodb, customer }) =>
                requestCustomerOrderInvoice(mongodb, customer, input, {
                  billTokens: ctx.billTokens ?? createBillTokenService(),
                  mailer: ctx.mailer,
                  apiOrigin: ctx.apiOrigin,
                  webOrigin: ctx.webOrigin,
                }),
            })
            .run()
            .map(({ invoice }) => invoice),
        );
      }),
    deleteAccount: protectedProcedure
      .input(deleteCustomerAccountInputSchema)
      .mutation(({ ctx }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "deleted",
              execute: ({ mongodb, customer }) =>
                deleteCustomerAccount(mongodb, customer, { mailer: ctx.mailer }),
            })
            .run()
            .map(({ deleted }) => deleted),
        );
      }),
  }),
  centers: router({
    list: publicProcedure.query(({ ctx }) => {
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
            buildPublicCenters(centers, weeklyHours, closures),
          ),
      );
    }),
  }),
  treatments: router({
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
  }),
  bonuses: router({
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
  }),
  beautyParties: router({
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
  }),
  highlights: router({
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
  }),
  news: router({
    list: publicProcedure.input(newsPageInputSchema.optional()).query(({ ctx, input }) => {
      const offset = input?.offset ?? 0;
      const limit = input?.limit ?? 12;
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "newsPage",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listNewsPage(mongodb, { offset, limit }),
                "Failed to load news list",
              ),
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
  }),
  gifts: router({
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
  }),
  products: router({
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
  }),
  booking: router({
    availability: publicProcedure.input(bookingAvailabilityInputSchema).query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "availability",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchBookingAvailability(mongodb, input.date, input.treatmentIds),
                "Failed to compute booking availability",
              ),
          })
          .run()
          .map(({ availability }) => availability),
      );
    }),
    create: protectedProcedure.input(createBookingInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "booking",
            execute: ({ mongodb, customer }) =>
              createCustomerBooking(mongodb, customer, input, { mailer: ctx.mailer }),
          })
          .run()
          .map(({ booking }) => booking),
      );
    }),
    cancel: protectedProcedure.input(cancelBookingInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "cancellation",
            execute: ({ mongodb, customer }) => cancelCustomerBooking(mongodb, customer, input),
          })
          .run()
          .map(({ cancellation }) => cancellation),
      );
    }),
  }),
  reviews: router({
    list: publicProcedure.input(reviewsPageInputSchema.optional()).query(({ ctx, input }) => {
      const offset = input?.offset ?? 0;
      const limit = input?.limit ?? 12;
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reviewsPage",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listPublicReviews(mongodb, { offset, limit }),
                "Failed to load customer reviews",
              ),
          })
          .run()
          .map(({ reviewsPage }) => reviewsPage),
      );
    }),
    pendingFeedback: protectedProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "pendingFeedback",
            execute: ({ mongodb, customer }) =>
              fromMongoPromise(
                findPendingAppointmentFeedback(mongodb, customer),
                "Failed to check pending appointment feedback",
              ),
          })
          .run()
          .map(({ pendingFeedback }) => pendingFeedback),
      );
    }),
    submit: protectedProcedure.input(submitReviewInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "review",
            execute: ({ mongodb, customer }) => submitCustomerReview(mongodb, customer, input),
          })
          .run()
          .map(({ review }) => review),
      );
    }),
    dismissFeedback: protectedProcedure
      .input(dismissFeedbackInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "dismissed",
              execute: ({ mongodb, customer }) =>
                fromMongoPromise(
                  dismissAppointmentFeedback(mongodb, customer, input.bookingId),
                  "Failed to dismiss appointment feedback",
                ),
            })
            .run()
            .map(({ dismissed }) => dismissed),
        );
      }),
  }),
  checkout: router({
    config: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "settings",
            execute: ({ mongodb }) =>
              fromMongoPromise(fetchCheckoutSettings(mongodb), "Failed to load checkout settings"),
          })
          .run()
          .map(({ settings }) =>
            sabadellCheckoutConfigSchema.parse({
              enabled: Boolean(ctx.sabadell?.isConfigured),
              jetId: ctx.sabadell?.isConfigured ? ctx.sabadell.jetId : null,
              iframeUrl: PAYCOMET_JET_IFRAME_BASE_URL,
              freeShippingThresholdEur: settings.freeChargeLimitEur,
              shippingFeeEur: settings.sendingChargeEur,
              testMode: ctx.sabadell?.testMode ?? true,
            }),
          ),
      );
    }),
    quote: publicProcedure.input(checkoutQuoteInputSchema).query(({ ctx, input }) => {
      const authenticated = Boolean(ctx.session?.user);
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "quote",
            execute: ({ mongodb }) =>
              ResultAsync.fromPromise(
                computeAuthoritativeOrderQuote(mongodb, input, { authenticated }),
                (error) => {
                  if (error instanceof CheckoutError) {
                    return apiError({
                      code:
                        error.code === "AUTH_REQUIRED"
                          ? "UNAUTHORIZED"
                          : error.code === "PRICE_CHANGED" || error.code === "DUPLICATE_SUBMISSION"
                            ? "CONFLICT"
                            : "BAD_REQUEST",
                      message: error.message,
                      service: "checkout",
                      originalError: error,
                    });
                  }
                  return apiError({
                    code: "INTERNAL_SERVER_ERROR",
                    message: "Failed to compute checkout quote",
                    service: "checkout",
                    originalError: error,
                  });
                },
              ),
          })
          .run()
          .map(({ quote }) => quote),
      );
    }),
  }),
  seasonal: router({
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
  }),
  newsletter: router({
    myStatus: protectedProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "status",
            execute: ({ mongodb, customer }) =>
              fromMongoPromise(
                fetchAuthenticatedNewsletterStatus(mongodb, customer),
                "Failed to load newsletter subscription status",
              ),
          })
          .run()
          .map(({ status }) => status),
      );
    }),
    subscribe: publicProcedure.input(newsletterSubscribeInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "optionalCustomer",
            execute: ({ mongodb }) =>
              fromMongoPromise<AuthSessionUser | null>(
                ctx.session?.user
                  ? resolveAuthenticatedCustomer(mongodb, ctx.session.user)
                  : Promise.resolve(null),
                "Failed to resolve customer session",
              ),
          })
          .step({
            name: "subscription",
            execute: ({ mongodb, optionalCustomer }) =>
              subscribeToNewsletter(mongodb, input, {
                mailer: ctx.mailer,
                tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
                webOrigin: ctx.webOrigin ?? "http://localhost:3000",
                apiOrigin: ctx.apiOrigin,
                authenticatedCustomer: optionalCustomer,
              }),
          })
          .run()
          .map(({ subscription }) => subscription),
      );
    }),
    confirm: publicProcedure.input(newsletterTokenInputSchema).mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "confirmation",
            execute: ({ mongodb }) =>
              confirmNewsletterSubscription(mongodb, input.token, {
                mailer: ctx.mailer,
                tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
                webOrigin: ctx.webOrigin ?? "http://localhost:3000",
                apiOrigin: ctx.apiOrigin,
              }),
          })
          .run()
          .map(({ confirmation }) => confirmation),
      );
    }),
    requestUnsubscribe: publicProcedure
      .input(newsletterRequestUnsubscribeInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "optionalCustomer",
              execute: ({ mongodb }) =>
                fromMongoPromise<AuthSessionUser | null>(
                  ctx.session?.user
                    ? resolveAuthenticatedCustomer(mongodb, ctx.session.user)
                    : Promise.resolve(null),
                  "Failed to resolve customer session",
                ),
            })
            .step({
              name: "unsubscribeRequest",
              execute: ({ mongodb, optionalCustomer }) =>
                requestNewsletterUnsubscribe(mongodb, input, {
                  mailer: ctx.mailer,
                  tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
                  webOrigin: ctx.webOrigin ?? "http://localhost:3000",
                  apiOrigin: ctx.apiOrigin,
                  authenticatedCustomer: optionalCustomer,
                }),
            })
            .run()
            .map(({ unsubscribeRequest }) => unsubscribeRequest),
        );
      }),
    unsubscribeWithToken: publicProcedure
      .input(newsletterTokenInputSchema)
      .mutation(({ ctx, input }) => {
        return unwrapOrThrowTRPC(
          ctx.orchestrator
            .step({
              name: "unsubscribed",
              execute: ({ mongodb }) =>
                unsubscribeNewsletterWithToken(mongodb, input.token, {
                  tokenService: ctx.newsletterTokens ?? createNewsletterTokenService(),
                }),
            })
            .run()
            .map(({ unsubscribed }) => unsubscribed),
        );
      }),
  }),
  gallery: router({
    list: publicProcedure.query(({ ctx }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "galleryPhotos",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                listPublicGalleryPhotos(mongodb),
                "Failed to load gallery photos",
              ),
          })
          .run()
          .map(({ galleryPhotos }) => galleryPhotos),
      );
    }),
  }),
});

export type AppRouter = typeof appRouter;
