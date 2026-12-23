import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface BookingHeroHeaderProps {
  confirmed: boolean;
  mobileStep: 1 | 2;
  selectedCount: number;
  hasSelectedSlot: boolean;
  currentStepIndex: number;
  onSelectMobileStep: (step: 1 | 2) => void;
  onSelectDesktopStep: (stepNum: number, sectionId: string) => void;
}

const DESKTOP_STEPS = [
  { num: 1, id: "booking-step-1", label: COPY.booking.step1Title },
  { num: 2, id: "booking-step-2", label: COPY.booking.step2Title },
  { num: 3, id: "booking-step-3", label: COPY.booking.step3Title },
] as const;

function MobileStepSegmentBar(props: {
  mobileStep: 1 | 2;
  selectedCount: number;
  hasSelectedSlot: boolean;
  onSelectMobileStep: (step: 1 | 2) => void;
}) {
  const { locale } = useLocale();
  const step1Done = () => props.selectedCount > 0 && props.mobileStep === 2;

  return (
    <div class="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/12 bg-white/6 p-1 lg:hidden">
      <button
        type="button"
        onClick={() => props.onSelectMobileStep(1)}
        class={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
          props.mobileStep === 1
            ? "bg-[#56ab29] text-white shadow-sm"
            : "text-stone-300 hover:text-white"
        }`}
      >
        <span
          class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
            step1Done()
              ? "bg-[#d3ff00] text-[#111111]"
              : props.mobileStep === 1
                ? "bg-white/25 text-white"
                : "bg-white/15 text-stone-300"
          }`}
        >
          {step1Done() ? "✓" : "1"}
        </span>
        <span>{locale() === "en" ? "Services" : "Servicios"}</span>
        <Show when={props.selectedCount > 0}>
          <span class="rounded-full bg-black/25 px-1.5 py-0.25 text-[10px] font-bold tabular-nums">
            {props.selectedCount}
          </span>
        </Show>
      </button>
      <button
        type="button"
        disabled={props.selectedCount === 0}
        onClick={() => props.onSelectMobileStep(2)}
        class={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
          props.mobileStep === 2
            ? "bg-[#56ab29] text-white shadow-sm"
            : "text-stone-300 hover:text-white"
        }`}
      >
        <span
          class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
            props.hasSelectedSlot
              ? "bg-[#d3ff00] text-[#111111]"
              : props.mobileStep === 2
                ? "bg-white/25 text-white"
                : "bg-white/15 text-stone-300"
          }`}
        >
          {props.hasSelectedSlot ? "✓" : "2"}
        </span>
        <span>{locale() === "en" ? "Studio & time" : "Centro y hora"}</span>
      </button>
    </div>
  );
}

function DesktopStepProgressBar(props: {
  currentStepIndex: number;
  onSelectDesktopStep: (stepNum: number, sectionId: string) => void;
}) {
  const { t } = useLocale();

  return (
    <div class="hidden flex-wrap items-center gap-2 self-start lg:flex lg:self-auto">
      <For each={DESKTOP_STEPS}>
        {(step) => {
          const isDone = () => props.currentStepIndex > step.num;
          const isCurrent = () => props.currentStepIndex === step.num;
          return (
            <button
              type="button"
              onClick={() => props.onSelectDesktopStep(step.num, step.id)}
              class={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isDone()
                  ? "border-[#56ab29]/50 bg-[#56ab29]/20 text-[#d3edc4] hover:bg-[#56ab29]/30"
                  : isCurrent()
                    ? "border-[#d3ff00]/60 bg-white/10 text-white hover:bg-white/15"
                    : "border-white/10 bg-white/4 text-stone-400 hover:text-stone-200"
              }`}
            >
              <span
                class={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                  isDone()
                    ? "bg-[#56ab29] text-white"
                    : isCurrent()
                      ? "bg-[#d3ff00] text-[#111111]"
                      : "bg-white/15 text-stone-300"
                }`}
              >
                {isDone() ? "✓" : step.num}
              </span>
              <span>{t(step.label)}</span>
            </button>
          );
        }}
      </For>
    </div>
  );
}

export function BookingHeroHeader(props: BookingHeroHeaderProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-4 text-white lg:py-9">
      <div
        class="pointer-events-none absolute -top-24 -right-20 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/12 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-7xl px-3 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="hidden items-center gap-2 text-xs text-stone-400 lg:flex"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-[#d3ff00]">{t(COPY.nav.booking)}</span>
        </nav>

        <div class="flex flex-col justify-between gap-3 lg:mt-3 lg:flex-row lg:items-end lg:gap-4">
          <div>
            <h1 class="font-display text-xl font-bold tracking-tight uppercase sm:text-2xl md:text-4xl">
              {t(COPY.booking.title)}
            </h1>
            <p class="mt-1.5 hidden max-w-2xl text-xs leading-relaxed text-stone-300 lg:block lg:text-sm">
              {t(COPY.booking.subtitle)}
            </p>
          </div>

          <Show when={!props.confirmed}>
            <MobileStepSegmentBar
              mobileStep={props.mobileStep}
              selectedCount={props.selectedCount}
              hasSelectedSlot={props.hasSelectedSlot}
              onSelectMobileStep={(step) => props.onSelectMobileStep(step)}
            />
          </Show>

          <DesktopStepProgressBar
            currentStepIndex={props.currentStepIndex}
            onSelectDesktopStep={(num, id) => props.onSelectDesktopStep(num, id)}
          />
        </div>
      </div>
    </section>
  );
}
