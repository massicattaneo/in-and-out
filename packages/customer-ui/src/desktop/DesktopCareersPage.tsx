import type { CareerApplicationResponse } from "@in-and-out/domain/careers";
import { Show } from "solid-js";
import { CareerApplicationForm } from "./careers/CareerApplicationForm";
import { CareerApplicationSuccessCard } from "./careers/CareerApplicationSuccessCard";
import { CareersCultureAside } from "./careers/CareersCultureAside";
import { CareersHeroSection } from "./careers/CareersHeroSection";
import { createCareerApplicationState } from "./careers/createCareerApplicationState";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getCareersBasePath } from "./treatmentHelpers";

export interface DesktopCareersPageProps {
  submitApplication?: (formData: FormData) => Promise<CareerApplicationResponse>;
}

/** Public bilingual "Work with us" page with CV file upload (`PDF`, `DOC`, `DOCX`). */
export function DesktopCareersPage(props: DesktopCareersPageProps) {
  const { locale, t } = useLocale();
  const application = createCareerApplicationState(props);

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.careers.seoTitle)}
        description={t(COPY.careers.seoDescription)}
        canonicalPath={getCareersBasePath(locale())}
        alternates={{ es: "/es/trabaja-con-nosotros", en: "/en/work-with-us" }}
      />

      <CareersHeroSection />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
          <CareersCultureAside />

          <div class="lg:col-span-7">
            <Show
              when={!application.submittedResult()}
              fallback={
                <Show when={application.submittedResult()}>
                  {(res) => (
                    <CareerApplicationSuccessCard result={res()} onReset={application.resetForm} />
                  )}
                </Show>
              }
            >
              <CareerApplicationForm state={application} />
            </Show>
          </div>
        </div>
      </section>
    </div>
  );
}
