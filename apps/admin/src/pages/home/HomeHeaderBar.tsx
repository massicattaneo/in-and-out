import type { DesktopUser } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { formatTodayHeading } from "./homeFormatting";

export interface HomeHeaderBarProps {
  user: DesktopUser | null;
  todayDate: string | null;
  loading: boolean;
  onRefresh: () => void;
}

export function HomeHeaderBar(props: HomeHeaderBarProps) {
  return (
    <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <Show when={props.user}>
          {(user) => (
            <h1 class="text-xl font-semibold tracking-tight text-stone-900">Hola, {user().name}</h1>
          )}
        </Show>
        <p class="mt-0.5 text-sm text-stone-500">
          <Show when={props.todayDate} fallback="Resumen ejecutivo de In & Out Belleza.">
            {(todayDate) => formatTodayHeading(todayDate())}
          </Show>
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <A
          href="/empleados?tab=horas"
          class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
        >
          Libro Firmas
        </A>
        <A
          href="/trimestres"
          class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
        >
          Trimestres
        </A>
        <A
          href="/estadisticas"
          class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
        >
          Estadísticas
        </A>
        <A
          href="/calendario"
          class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
        >
          Calendario
        </A>
        <a
          href="/center/"
          class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50"
        >
          Ir a Centro ↗
        </a>
        <button
          type="button"
          onClick={() => props.onRefresh()}
          disabled={props.loading}
          class="rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-stone-800 disabled:opacity-50"
        >
          {props.loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
    </div>
  );
}
