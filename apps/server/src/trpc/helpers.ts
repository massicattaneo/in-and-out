import {
  apiError,
  unwrapOrThrowTRPC,
  type ApiError,
  type AuthMeResponse,
} from "@in-and-out/domain";
import { ResultAsync } from "neverthrow";
import { resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";
import { publicProcedure, router } from "./trpc.js";

/** Wraps a MongoDB promise in a typed `ResultAsync<T, ApiError>`. */
export function fromMongoPromise<T>(
  promise: Promise<T>,
  message: string,
): ResultAsync<T, ApiError> {
  return ResultAsync.fromPromise(promise, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message,
      service: "mongodb",
      originalError: error,
    }),
  );
}

/** Shared `auth.me` sub-router used by both customer and desktop tRPC routers. */
export function createAuthRouter() {
  return router({
    me: publicProcedure.query(async ({ ctx }): Promise<AuthMeResponse> => {
      const providers = ctx.authProviders ?? { google: false, apple: false, facebook: false };
      const sessionUser = ctx.session?.user;
      if (!sessionUser) {
        return {
          authenticated: false,
          user: null,
          providers,
        };
      }

      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "customer",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                resolveAuthenticatedCustomer(mongodb, sessionUser),
                "Failed to resolve authenticated user",
              ),
          })
          .run()
          .map(({ customer }) => ({
            authenticated: true,
            user: customer,
            providers,
          })),
      );
    }),
  });
}
