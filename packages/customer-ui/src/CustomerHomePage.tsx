import type { ApiClient, AuthApiClient } from "@in-and-out/api-client";
import { createContext, useContext, type Accessor, type ParentProps } from "solid-js";
import { Button } from "@in-and-out/ui";

export interface CustomerPlatformAdapter {
  platform: "web" | "mobile";
  apiBaseUrl?: string;
  apiClient?: ApiClient;
  authClient?: AuthApiClient;
  onSignInRequest?: () => void;
}

const defaultAdapter: CustomerPlatformAdapter = { platform: "web" };

const CustomerPlatformContext = createContext<Accessor<CustomerPlatformAdapter>>(
  () => defaultAdapter,
);

export function CustomerPlatformProvider(props: ParentProps<{ adapter: CustomerPlatformAdapter }>) {
  const getAdapter = () => props.adapter;

  return (
    <CustomerPlatformContext.Provider value={getAdapter}>
      {props.children}
    </CustomerPlatformContext.Provider>
  );
}

export function useCustomerPlatform(): Accessor<CustomerPlatformAdapter> {
  return useContext(CustomerPlatformContext);
}

export function CustomerHomePage() {
  const platform = useCustomerPlatform();

  return (
    <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between bg-stone-50 px-4 py-6 text-stone-900">
      <header class="space-y-2">
        <span class="inline-block rounded-full bg-stone-200 px-3 py-1 text-xs font-medium tracking-wide uppercase">
          In &amp; Out Belleza · {platform().platform}
        </span>
        <h1 class="text-2xl font-semibold tracking-tight">Book your next beauty treatment</h1>
        <p class="text-sm text-stone-600">One customer account across all 3 beauty centers.</p>
      </header>

      <section class="my-8 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h2 class="text-base font-medium">3 Beauty Centers</h2>
        <p class="mt-1 text-sm text-stone-600">
          Choose a center, select your service, and manage your appointments from web or mobile.
        </p>
      </section>

      <footer class="pt-4">
        <Button class="w-full" onClick={() => platform().onSignInRequest?.()}>
          Sign in to book
        </Button>
      </footer>
    </main>
  );
}
