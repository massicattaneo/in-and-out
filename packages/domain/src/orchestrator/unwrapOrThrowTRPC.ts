import { ResultAsync } from "neverthrow";
import { TRPCError } from "@trpc/server";
import type { ApiError } from "./getTrpcLoggerMiddleware.js";

function toTrpcPlatformError(err: ApiError): TRPCError {
  return new TRPCError({
    code: err.code,
    message: err.message,
    cause: err,
  });
}

async function unwrapOrThrowTRPC<T>(r: ResultAsync<T, ApiError>): Promise<T> {
  return r.match(
    (value) => value,
    (err) => {
      throw toTrpcPlatformError(err);
    },
  );
}

export { unwrapOrThrowTRPC };
