import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { DesktopRouter } from "@in-and-out/server/desktopRouter";
import type { AppRouter } from "@in-and-out/server/router";

export interface ApiClientOptions {
  baseUrl: string;
  getHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}

function createBatchLink(endpointPath: string, options: ApiClientOptions) {
  const normalizedBaseUrl = options.baseUrl.replace(/\/+$/, "");

  return httpBatchLink({
    url: `${normalizedBaseUrl}${endpointPath}`,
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
  });
}

export function createApiClient(options: ApiClientOptions) {
  return createTRPCClient<AppRouter>({
    links: [createBatchLink("/trpc", options)],
  });
}

/** Creates a tRPC client connected to the separate beauty center desktop router (`/trpc-desktop`). */
export function createDesktopApiClient(options: ApiClientOptions) {
  return createTRPCClient<DesktopRouter>({
    links: [createBatchLink("/trpc-desktop", options)],
  });
}

export { createAuthApiClient, type AuthApiClient, type AuthApiClientOptions } from "./auth.js";

export type ApiClient = ReturnType<typeof createApiClient>;
export type DesktopApiClient = ReturnType<typeof createDesktopApiClient>;
