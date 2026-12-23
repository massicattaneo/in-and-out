import type {
  NewsletterAudienceEstimateOutput,
  NewsletterAudienceSegment,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { NEWSLETTER_SEGMENT_OPTIONS, type NewsletterCenterOption } from "./newsletterFormatting";

export interface NewsletterAudienceSelectorProps {
  segment: NewsletterAudienceSegment;
  onSelectSegment: (segment: NewsletterAudienceSegment) => void;
  centerIndex: number;
  onSelectCenterIndex: (index: number) => void;
  centers: ReadonlyArray<NewsletterCenterOption>;
  estimate: NewsletterAudienceEstimateOutput | null;
  loadingEstimate: boolean;
}

export function NewsletterAudienceSelector(props: NewsletterAudienceSelectorProps) {
  return (
    <div class="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-semibold text-stone-800">Audiencia objetivo</span>
        <span class="text-xs font-medium text-stone-700">
          <Show when={!props.loadingEstimate} fallback="Calculando...">
            <Show when={props.estimate}>
              {(est) => (
                <>
                  <strong>{est().totalRecipients}</strong> destinatarias
                  <Show when={est().estimatedDays > 0}>
                    {" "}
                    · ~{est().estimatedDays} día{est().estimatedDays === 1 ? "" : "s"} de envío
                  </Show>
                </>
              )}
            </Show>
          </Show>
        </span>
      </div>

      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <For each={NEWSLETTER_SEGMENT_OPTIONS}>
          {(opt) => (
            <button
              type="button"
              onClick={() => props.onSelectSegment(opt.id)}
              class={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                props.segment === opt.id
                  ? "border-[#56ab29] bg-[#f5faf2] text-stone-950"
                  : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <div class="text-xs font-semibold">{opt.label}</div>
              <div class="text-[11px] text-stone-500">{opt.desc}</div>
            </button>
          )}
        </For>
      </div>

      <Show when={props.segment === "center" && props.centers.length > 0}>
        <div class="pt-1">
          <select
            aria-label="Centro de audiencia"
            value={String(props.centerIndex)}
            onChange={(e) => props.onSelectCenterIndex(Number(e.currentTarget.value))}
            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none sm:w-64"
          >
            <For each={props.centers}>
              {(c) => <option value={String(c.index)}>{c.label}</option>}
            </For>
          </select>
        </div>
      </Show>
    </div>
  );
}
