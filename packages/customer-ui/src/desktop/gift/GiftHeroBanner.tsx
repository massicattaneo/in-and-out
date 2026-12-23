import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";
import type { GiftBuilderState } from "./createGiftBuilderState";

interface GiftHeroBannerProps {
  state: GiftBuilderState;
}

interface MobileStepTabProps {
  stepIndex: number;
  label: string;
  isActive: boolean;
  isDone: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

function MobileStepTab(props: MobileStepTabProps) {
  const badgeClass = () => {
    if (props.isDone) return "bg-[#d3ff00] text-[#111111]";
    if (props.isActive) return "bg-white/25 text-white";
    return "bg-white/15 text-stone-300";
  };

  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={() => props.onSelect()}
      class={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
        props.isActive ? "bg-[#56ab29] text-white shadow-sm" : "text-stone-300 hover:text-white"
      }`}
    >
      <span
        class={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${badgeClass()}`}
      >
        {props.isDone ? "✓" : String(props.stepIndex + 1)}
      </span>
      <span class="truncate">{props.label}</span>
    </button>
  );
}

function GiftMobileStepBar(props: GiftHeroBannerProps) {
  const { locale } = useLocale();
  const activeStep = () => props.state.giftDraft().activeStep;
  const hasValue = () => props.state.giftTotal() > 0;
  const hasRecipient = () => props.state.giftDraft().name.trim().length > 0;

  return (
    <div class="grid grid-cols-3 gap-1 rounded-2xl border border-white/12 bg-white/6 p-1 lg:hidden">
      <MobileStepTab
        stepIndex={0}
        label={locale() === "en" ? "Gift" : "Regalo"}
        isActive={activeStep() === 0}
        isDone={hasValue() && activeStep() > 0}
        onSelect={() => props.state.setStep(0)}
      />
      <MobileStepTab
        stepIndex={1}
        label={locale() === "en" ? "Message" : "Mensaje"}
        isActive={activeStep() === 1}
        isDone={hasRecipient() && activeStep() > 1}
        disabled={!hasValue()}
        onSelect={() => props.state.setStep(1)}
      />
      <MobileStepTab
        stepIndex={2}
        label={locale() === "en" ? "Preview" : "Tarjeta"}
        isActive={activeStep() === 2}
        isDone={false}
        disabled={!hasValue() || !hasRecipient()}
        onSelect={() => {
          props.state.setPreviewPage(1);
          props.state.setStep(2);
        }}
      />
    </div>
  );
}

export function GiftHeroBanner(props: GiftHeroBannerProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-4 text-white lg:py-16">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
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
          <span class="text-[#d3ff00]">{t(COPY.nav.gift)}</span>
        </nav>

        <div class="flex flex-col justify-between gap-3 lg:mt-5 lg:flex-row lg:items-end lg:gap-6">
          <div class="max-w-2xl">
            <span class="hidden rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#feaeff] uppercase lg:inline-block">
              {t(COPY.giftPage.heroBadge)}
            </span>
            <h1 class="font-display text-xl font-bold tracking-tight uppercase sm:text-2xl lg:mt-4 lg:text-5xl">
              {t(COPY.giftPage.heroTitle)}
            </h1>
            <p class="mt-3 hidden text-sm leading-relaxed text-stone-300 lg:block lg:text-base">
              {t(COPY.giftPage.heroSubtitle)}
            </p>
          </div>

          <GiftMobileStepBar state={props.state} />

          <div class="hidden flex-wrap gap-2 lg:flex">
            <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
              ✓ {t(COPY.giftPage.pillPdf)}
            </span>
            <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
              ✓ {t(COPY.giftPage.pillQr)}
            </span>
            <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
              ✓ {t(COPY.giftPage.pillValid)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
