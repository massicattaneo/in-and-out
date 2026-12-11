import type { DesktopUser } from "@in-and-out/domain";
import { Show } from "solid-js";

export interface HomePageProps {
  user: DesktopUser | null;
}

export function HomePage(props: HomePageProps) {
  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto p-6">
      <Show when={props.user}>
        {(user) => (
          <div>
            <h1 class="text-lg font-semibold tracking-tight text-stone-900">Hola, {user().name}</h1>
            <p class="mt-1 text-sm text-stone-500">
              Panel de administración de In &amp; Out Belleza.
            </p>
          </div>
        )}
      </Show>
    </section>
  );
}
