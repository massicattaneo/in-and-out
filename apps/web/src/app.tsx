import { createApiClient, type ApiClient } from "@in-and-out/api-client";
import { CustomerPlatformProvider, DesktopHomePage, DesktopShell } from "@in-and-out/customer-ui";

export interface AppProps {
  apiBaseUrl?: string;
  apiClient?: ApiClient;
}

export function App(props: AppProps = {}) {
  const apiClient =
    props.apiClient ??
    createApiClient({
      baseUrl: props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000",
    });

  return (
    <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
      <DesktopShell>
        <DesktopHomePage />
      </DesktopShell>
    </CustomerPlatformProvider>
  );
}
