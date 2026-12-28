import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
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
    <div class="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#1c2e16]/12 bg-white/65 p-1 backdrop-blur-md lg:hidden">
      <button
        type="button"
        onClick={() => props.onSelectMobileStep(1)}
        class={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
          props.mobileStep === 1
            ? "bg-[#56ab29] text-white shadow-sm"
            : "text-[#283823] hover:bg-white/70 hover:text-[#142010]"
        }`}
      >
        <span
          class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
            step1Done()
              ? "bg-[#142010] text-white"
              : props.mobileStep === 1
                ? "bg-white/25 text-white"
                : "bg-[#1c2e16]/10 text-[#283823]"
          }`}
        >
          {step1Done() ? "✓" : "1"}
        </span>
        <span>{locale() === "en" ? "Services" : "Servicios"}</span>
        <Show when={props.selectedCount > 0}>
          <span
            class={`rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums ${
              props.mobileStep === 1 ? "bg-black/20 text-white" : "bg-[#1c2e16]/10 text-[#142010]"
            }`}
          >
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
            : "text-[#283823] hover:bg-white/70 hover:text-[#142010]"
        }`}
      >
        <span
          class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
            props.hasSelectedSlot
              ? "bg-[#142010] text-white"
              : props.mobileStep === 2
                ? "bg-white/25 text-white"
                : "bg-[#1c2e16]/10 text-[#283823]"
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
              class={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md transition-colors ${
                isDone()
                  ? "border-[#56ab29]/45 bg-[#56ab29]/15 text-[#1c400c] hover:bg-[#56ab29]/22"
                  : isCurrent()
                    ? "border-[#142010]/20 bg-white/85 text-[#142010] shadow-2xs hover:bg-white"
                    : "border-[#1c2e16]/12 bg-white/45 text-[#495f42] hover:bg-white/70 hover:text-[#142010]"
              }`}
            >
              <span
                class={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                  isDone()
                    ? "bg-[#56ab29] text-white"
                    : isCurrent()
                      ? "bg-[#142010] text-white"
                      : "bg-[#1c2e16]/12 text-[#3b5233]"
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
    <PageHeroBanner class="py-4 lg:py-9">
      <div class="relative mx-auto max-w-7xl px-3 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="hidden items-center gap-2 text-xs text-[#3b5233] lg:flex"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.nav.booking)}</span>
        </nav>

        <div class="flex flex-col justify-between gap-3 lg:mt-3 lg:flex-row lg:items-end lg:gap-4">
          <div>
            <h1 class="font-display text-xl font-bold tracking-tight text-[#142010] uppercase sm:text-2xl md:text-4xl">
              {t(COPY.booking.title)}
            </h1>
            <p class="mt-1.5 hidden max-w-2xl text-xs leading-relaxed text-[#283823] lg:block lg:text-sm">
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
    </PageHeroBanner>
  );
}
