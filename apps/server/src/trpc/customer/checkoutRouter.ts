import {
  apiError,
  checkoutQuoteInputSchema,
  sabadellCheckoutConfigSchema,
  unwrapOrThrowTRPC,
  type ApiError,
} from "@in-and-out/domain";
import { ResultAsync } from "neverthrow";
import { PAYCOMET_JET_IFRAME_BASE_URL } from "../../payments/sabadell.js";
import {
  CheckoutError,
  computeAuthoritativeOrderQuote,
  fetchCheckoutSettings,
} from "../../repositories/checkout.js";
import { fromMongoPromise } from "../helpers.js";
import { publicProcedure, router } from "../trpc.js";

function mapCheckoutQuoteError(error: unknown): ApiError {
  if (error instanceof CheckoutError) {
    const code =
      error.code === "AUTH_REQUIRED"
        ? "UNAUTHORIZED"
        : error.code === "PRICE_CHANGED" || error.code === "DUPLICATE_SUBMISSION"
          ? "CONFLICT"
          : "BAD_REQUEST";
    return apiError({
      code,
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
}

export const checkoutRouter = router({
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
              mapCheckoutQuoteError,
            ),
        })
        .run()
        .map(({ quote }) => quote),
    );
  }),
});
