import "@in-and-out/ui/styles.css";
import { CustomerHomePage, CustomerPlatformProvider } from "@in-and-out/customer-ui";
import { createSignal, Show } from "solid-js";

export function MobileApp() {
  const [roleView, setRoleView] = createSignal<"customer" | "worker">("customer");

  return (
    <div class="min-h-dvh bg-stone-50">
      <div class="flex items-center justify-center gap-2 border-b border-stone-200 bg-white px-4 py-2 text-xs">
        <button
          type="button"
          class={`rounded-lg px-3 py-1 font-medium ${roleView() === "customer" ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"}`}
          onClick={() => setRoleView("customer")}
        >
          Customer View
        </button>
        <button
          type="button"
          class={`rounded-lg px-3 py-1 font-medium ${roleView() === "worker" ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"}`}
          onClick={() => setRoleView("worker")}
        >
          Worker View
        </button>
      </div>

      <Show
        when={roleView() === "customer"}
        fallback={
          <main class="mx-auto max-w-md px-4 py-6 text-stone-900">
            <h1 class="text-xl font-semibold">Worker Schedule</h1>
            <p class="mt-2 text-sm text-stone-600">
              Multi-center staff workspace across the 3 beauty centers.
            </p>
          </main>
        }
      >
        <CustomerPlatformProvider adapter={{ platform: "mobile" }}>
          <CustomerHomePage />
        </CustomerPlatformProvider>
      </Show>
    </div>
  );
}
