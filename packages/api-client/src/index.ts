import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { stripTrailingSlashes } from "@in-and-out/domain";
import type { AdminRouter } from "@in-and-out/server/adminRouter";
import type { DesktopRouter } from "@in-and-out/server/desktopRouter";
import type { AppRouter } from "@in-and-out/server/router";
import type { WorkerRouter } from "@in-and-out/server/workerRouter";

export interface ApiClientOptions {
  baseUrl: string;
  getHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  credentials?: RequestCredentials;
  fetchImpl?: typeof fetch;
}

function createBatchLink(endpointPath: string, options: ApiClientOptions) {
  const normalizedBaseUrl = stripTrailingSlashes(options.baseUrl);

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

/** Creates a tRPC client connected to the dedicated admin back-office router (`/trpc-admin`). */
export function createAdminApiClient(options: ApiClientOptions) {
  return createTRPCClient<AdminRouter>({
    links: [createBatchLink("/trpc-admin", options)],
  });
}

/** Creates a tRPC client connected to the dedicated mobile-first worker router (`/trpc-worker`). */
export function createWorkerApiClient(options: ApiClientOptions) {
  return createTRPCClient<WorkerRouter>({
    links: [createBatchLink("/trpc-worker", options)],
  });
}

export { createAuthApiClient, type AuthApiClient, type AuthApiClientOptions } from "./auth.js";

export type ApiClient = ReturnType<typeof createApiClient>;
export type DesktopApiClient = ReturnType<typeof createDesktopApiClient>;
export type AdminApiClient = ReturnType<typeof createAdminApiClient>;
export type WorkerApiClient = ReturnType<typeof createWorkerApiClient>;
