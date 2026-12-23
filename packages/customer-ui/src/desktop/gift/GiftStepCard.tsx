import { Show, type ParentProps } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { GiftBuilderState } from "./createGiftBuilderState";

export interface GiftStepCardProps {
  stepIndex: number;
  badgeNumber: string;
  stepLabel: string;
  title: string;
  bodyClass: string;
  state: GiftBuilderState;
}

export function GiftStepCard(props: ParentProps<GiftStepCardProps>) {
  const { t } = useLocale();
  const isActive = () => props.state.giftDraft().activeStep === props.stepIndex;
  const isCompleted = () => props.state.giftDraft().activeStep > props.stepIndex;

  const badgeClass = () => {
    if (isCompleted()) return "bg-[#d3edc4] text-[#36671b]";
    if (isActive()) return "bg-[#111111] text-[#d3ff00]";
    return "bg-[#eeeeee] text-[#7d7d7d]";
  };

  return (
    <div
      ref={(el) => props.state.registerStepCardRef(props.stepIndex, el)}
      class={`rounded-3xl border bg-white p-4 transition-[border-color,box-shadow] duration-300 sm:p-6 md:p-8 ${
        isActive()
          ? "block border-[#56ab29]/45 shadow-md"
          : "hidden border-black/8 shadow-xs lg:block"
      }`}
    >
      <div
        ref={(el) => props.state.registerStepHeaderRef(props.stepIndex, el)}
        class="flex flex-wrap items-center justify-between gap-3"
      >
        <div class="flex items-center gap-3.5">
          <span
            class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors duration-300 ${badgeClass()}`}
          >
            {isCompleted() ? "✓" : props.badgeNumber}
          </span>
          <div>
            <p class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
              {props.stepLabel}
            </p>
            <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
              {props.title}
            </h2>
          </div>
        </div>

        <Show when={isCompleted()}>
          <button
            type="button"
            onClick={() => props.state.setStep(props.stepIndex)}
            class="cursor-pointer rounded-xl border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
          >
            {t(COPY.giftPage.editStep)}
          </button>
        </Show>
      </div>

      <div
        class={`grid transition-[grid-template-rows,opacity,visibility] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isActive()
            ? "visible grid-rows-[1fr] opacity-100"
            : "pointer-events-none invisible grid-rows-[0fr] opacity-0"
        }`}
        aria-hidden={!isActive()}
      >
        <div class="overflow-hidden">
          <div
            class={`${props.bodyClass} pt-6 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isActive() ? "translate-y-0" : "-translate-y-2"
            }`}
          >
            {props.children}
          </div>
        </div>
      </div>
    </div>
  );
}
