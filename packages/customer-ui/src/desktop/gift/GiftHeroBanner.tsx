import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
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
    if (props.isDone) return "bg-[#142010] text-white";
    if (props.isActive) return "bg-white/25 text-white";
    return "bg-[#1c2e16]/12 text-[#283823]";
  };

  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={() => props.onSelect()}
      class={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
        props.isActive
          ? "bg-[#56ab29] text-white shadow-sm"
          : "text-[#283823] hover:bg-white/70 hover:text-[#142010]"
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
    <div class="grid grid-cols-3 gap-1 rounded-2xl border border-[#1c2e16]/12 bg-white/65 p-1 backdrop-blur-md lg:hidden">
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
    <PageHeroBanner class="py-4 lg:py-16">
      <div class="relative mx-auto max-w-7xl px-3 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="hidden items-center gap-2 text-xs text-[#3b5233] lg:flex"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.nav.gift)}</span>
        </nav>

        <div class="flex flex-col justify-between gap-3 lg:mt-5 lg:flex-row lg:items-end lg:gap-6">
          <div class="max-w-2xl">
            <span class="hidden rounded-full border border-[#56ab29]/25 bg-white/75 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#2d6912] uppercase backdrop-blur-md lg:inline-block">
              {t(COPY.giftPage.heroBadge)}
            </span>
            <h1 class="font-display text-xl font-bold tracking-tight text-[#142010] uppercase sm:text-2xl lg:mt-4 lg:text-5xl">
              {t(COPY.giftPage.heroTitle)}
            </h1>
            <p class="mt-3 hidden text-sm leading-relaxed text-[#283823] lg:block lg:text-base">
              {t(COPY.giftPage.heroSubtitle)}
            </p>
          </div>

          <GiftMobileStepBar state={props.state} />

          <div class="hidden flex-wrap gap-2 lg:flex">
            <span class="rounded-full border border-[#1c2e16]/12 bg-white/70 px-3.5 py-1.5 text-xs font-medium text-[#142010] backdrop-blur-md">
              ✓ {t(COPY.giftPage.pillPdf)}
            </span>
            <span class="rounded-full border border-[#1c2e16]/12 bg-white/70 px-3.5 py-1.5 text-xs font-medium text-[#142010] backdrop-blur-md">
              ✓ {t(COPY.giftPage.pillQr)}
            </span>
            <span class="rounded-full border border-[#1c2e16]/12 bg-white/70 px-3.5 py-1.5 text-xs font-medium text-[#142010] backdrop-blur-md">
              ✓ {t(COPY.giftPage.pillValid)}
            </span>
          </div>
        </div>
      </div>
    </PageHeroBanner>
  );
}
