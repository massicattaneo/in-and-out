import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "@in-and-out/server/router";

export interface ApiClientOptions {
  baseUrl: string;
  getHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}

export function createApiClient(options: ApiClientOptions) {
  const normalizedBaseUrl = options.baseUrl.replace(/\/+$/, "");

  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${normalizedBaseUrl}/trpc`,
        fetch(url, init) {
          const fetchFn = options.fetchImpl ?? fetch;
          return fetchFn(url, {
            ...init,
            credentials: options.credentials ?? "include",
          });
        },
        async headers() {
          if (!options.getHeaders) return {};
          return await options.getHeaders();
        },
      }),
    ],
  });
}

export { createAuthApiClient, type AuthApiClient, type AuthApiClientOptions } from "./auth.js";

export type ApiClient = ReturnType<typeof createApiClient>;
