import "@in-and-out/ui/styles.css";
import { BEAUTY_CENTER_SLUGS, type BeautyCenterSlug } from "@in-and-out/domain";
import { createSignal, For } from "solid-js";

export function DesktopApp() {
  const [activeCenter, setActiveCenter] = createSignal<BeautyCenterSlug>("center-1");

  return (
    <div class="flex min-h-screen bg-stone-100 text-stone-900">
      <aside class="w-60 border-r border-stone-200 bg-white p-4">
        <h1 class="text-base font-semibold">Beauty Centers</h1>
        <nav class="mt-4 space-y-1">
          <For each={BEAUTY_CENTER_SLUGS}>
            {(slug) => (
              <button
                type="button"
                class={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${activeCenter() === slug ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
                onClick={() => setActiveCenter(slug)}
              >
                {slug}
              </button>
            )}
          </For>
        </nav>
      </aside>
      <main class="flex-1 p-8">
        <h2 class="text-2xl font-semibold">Active Center: {activeCenter()}</h2>
        <p class="mt-2 text-sm text-stone-600">
          Desktop management workspace for the 3 beauty centers.
        </p>
      </main>
    </div>
  );
}
