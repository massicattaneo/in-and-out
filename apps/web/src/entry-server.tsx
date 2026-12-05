import { createApiClient } from "@in-and-out/api-client";
import { generateHydrationScript, renderToStringAsync } from "solid-js/web";
import { App } from "./app";

export interface RenderOptions {
  headers?: Headers;
}

export async function render(
  _url?: string,
  options?: RenderOptions,
): Promise<{ head: string; html: string }> {
  const apiBaseUrl =
    process.env.API_URL ??
    process.env.VITE_API_URL ??
    import.meta.env.VITE_API_URL ??
    "http://localhost:4000";
  const cookie = options?.headers?.get("cookie");
  const apiClient = createApiClient({
    baseUrl: apiBaseUrl,
    getHeaders: cookie ? () => ({ cookie }) : undefined,
  });

  const html = await renderToStringAsync(() => <App apiClient={apiClient} />);
  const head = generateHydrationScript();
  return { head, html };
}
