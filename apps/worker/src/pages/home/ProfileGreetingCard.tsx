import { Show } from "solid-js";
import { formatSpanishLongDate, getInitials } from "../../utils/format";

export interface ProfileGreetingCardProps {
  displayName: string;
  photoUrl: string | null;
  shiftDate: string;
  email: string;
}

export function ProfileGreetingCard(props: ProfileGreetingCardProps) {
  return (
    <div class="flex items-center gap-3.5 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <Show
        when={props.photoUrl}
        fallback={
          <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#d3edc4] text-base font-bold text-[#36671b]">
            {getInitials(props.displayName)}
          </div>
        }
      >
        {(src) => (
          <img
            src={src()}
            alt={props.displayName}
            class="h-14 w-14 shrink-0 rounded-2xl border border-stone-200 object-cover"
          />
        )}
      </Show>

      <div class="min-w-0 flex-1">
        <p class="text-[11px] font-medium text-stone-500">
          {formatSpanishLongDate(props.shiftDate)}
        </p>
        <h1 class="truncate text-lg font-bold tracking-tight text-stone-900">
          Hola, {props.displayName}
        </h1>
        <Show when={props.email}>
          <p class="truncate text-xs text-stone-500">{props.email}</p>
        </Show>
      </div>
    </div>
  );
}
