import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { stripTrailingSlashes } from "@in-and-out/domain";

export interface AuthApiClientOptions {
  baseUrl: string;
  credentials?: RequestCredentials;
  getToken?: () => Promise<string | null | undefined> | string | null | undefined;
  onTokenChange?: (token: string | null) => void;
  fetchImpl?: typeof fetch;
}

/**
 * Creates a Better Auth HTTP client configured for both cookie-based web SSR
 * and bearer-token native Tauri clients (Email+Password, Email OTP, OAuth).
 */
export function createAuthApiClient(options: AuthApiClientOptions) {
  const normalizedBaseUrl = stripTrailingSlashes(options.baseUrl);

  return createAuthClient({
    baseURL: normalizedBaseUrl,
    plugins: [emailOTPClient()],
    fetchOptions: {
      credentials: options.credentials ?? "include",
      ...(options.fetchImpl ? { customFetchImpl: options.fetchImpl } : {}),
      ...(options.getToken
        ? {
            auth: {
              type: "Bearer",
              token: async () => (await options.getToken?.()) ?? undefined,
            },
          }
        : {}),
      onSuccess(ctx) {
        if (!options.onTokenChange) return;
        const token = ctx.response.headers.get("set-auth-token");
        if (token) {
          options.onTokenChange(token);
        }
      },
    },
  });
}

export type AuthApiClient = ReturnType<typeof createAuthApiClient>;
