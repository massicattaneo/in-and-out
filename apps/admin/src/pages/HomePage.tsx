import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminClosureItem, DesktopUser } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createSignal, For, onMount, Show } from "solid-js";

export interface HomePageProps {
  user: DesktopUser | null;
  adminClient: AdminApiClient;
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function HomePage(props: HomePageProps) {
  const [pendingHolidays, setPendingHolidays] = createSignal<AdminClosureItem[]>([]);

  onMount(() => {
    const currentYear = new Date().getFullYear();
    void Promise.all([
      props.adminClient.closures.list.query({
        year: currentYear,
        type: "holiday",
        status: "pending",
      }),
      props.adminClient.closures.list.query({
        year: currentYear + 1,
        type: "holiday",
        status: "pending",
      }),
    ])
      .then(([thisYear, nextYear]) => {
        const seen = new Set<string>();
        const merged: AdminClosureItem[] = [];
        for (const item of [...thisYear.items, ...nextYear.items]) {
          if (item.type !== "holiday" || item.status !== "pending") continue;
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          merged.push(item);
        }
        merged.sort((a, b) => a.from - b.from);
        setPendingHolidays(merged);
      })
      .catch(() => {
        // Non-blocking banner
      });
  });

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto p-6">
      <div class="mx-auto max-w-5xl space-y-5">
        <Show when={props.user}>
          {(user) => (
            <div>
              <h1 class="text-lg font-semibold tracking-tight text-stone-900">
                Hola, {user().name}
              </h1>
              <p class="mt-1 text-sm text-stone-500">
                Panel de administración de In &amp; Out Belleza.
              </p>
            </div>
          )}
        </Show>

        <Show when={pendingHolidays().length > 0}>
          <div
            role="status"
            aria-label="Solicitudes de vacaciones pendientes"
            class="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 shadow-xs"
          >
            <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-2 text-xs font-bold text-white">
                    {pendingHolidays().length}
                  </span>
                  <h2 class="text-sm font-semibold text-amber-950">
                    {pendingHolidays().length === 1
                      ? "Hay 1 solicitud de vacaciones pendiente de revisar"
                      : `Hay ${pendingHolidays().length} solicitudes de vacaciones pendientes de revisar`}
                  </h2>
                </div>
                <p class="text-xs text-amber-900/80">
                  Revisa y aprueba o rechaza las solicitudes enviadas por el equipo.
                </p>
              </div>

              <A
                href="/empleados?tab=vacaciones"
                class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-950"
              >
                Revisar solicitudes
                <span aria-hidden="true">→</span>
              </A>
            </div>

            <div class="mt-3.5 flex flex-wrap gap-2">
              <For each={pendingHolidays().slice(0, 4)}>
                {(item) => {
                  const rangeLabel =
                    item.fromDate === item.toDate
                      ? formatShortDate(item.fromDate)
                      : `${formatShortDate(item.fromDate)} – ${formatShortDate(item.toDate)}`;
                  return (
                    <span class="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white/90 px-3 py-1.5 text-xs text-stone-800">
                      <strong class="font-semibold text-stone-950">
                        {item.workerLabel || item.description}
                      </strong>
                      <span class="text-stone-500">·</span>
                      <span>{rangeLabel}</span>
                      <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        {item.daysCount} {item.daysCount === 1 ? "día" : "días"}
                      </span>
                    </span>
                  );
                }}
              </For>
              <Show when={pendingHolidays().length > 4}>
                <span class="inline-flex items-center rounded-xl border border-amber-200 bg-amber-100/70 px-3 py-1.5 text-xs font-semibold text-amber-900">
                  +{pendingHolidays().length - 4} más
                </span>
              </Show>
            </div>
          </div>
        </Show>
      </div>
    </section>
  );
}
