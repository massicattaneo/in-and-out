import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  CAREERS_ALLOWED_EXTENSIONS,
  CAREERS_ROLE_IDS,
  MAX_CAREERS_CV_BYTES,
  type CareerApplicationResponse,
  type CareersRoleId,
} from "@in-and-out/domain/careers";
import { Button } from "@in-and-out/ui";
import { createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { getCenterDisplayName } from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getCareersBasePath, getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopCareersPageProps {
  submitApplication?: (formData: FormData) => Promise<CareerApplicationResponse>;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function isAllowedCvFile(file: File): boolean {
  const lower = file.name.trim().toLowerCase();
  return CAREERS_ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Public bilingual "Work with us" page with CV file upload (`PDF`, `DOC`, `DOCX`). */
export function DesktopCareersPage(props: DesktopCareersPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const { centers } = useCenters();

  const [name, setName] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [roleId, setRoleId] = createSignal<CareersRoleId>("threading");
  const [centerLabel, setCenterLabel] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [selectedFile, setSelectedFile] = createSignal<File | null>(null);
  const [dragActive, setDragActive] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [submittedResult, setSubmittedResult] = createSignal<CareerApplicationResponse | null>(
    null,
  );

  let fileInputRef: HTMLInputElement | undefined;

  const validateAndSetFile = (file: File | null) => {
    setErrorMessage(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!isAllowedCvFile(file)) {
      setSelectedFile(null);
      setErrorMessage(t(COPY.careers.invalidFileTypeError));
      return;
    }
    if (file.size <= 0 || file.size > MAX_CAREERS_CV_BYTES) {
      setSelectedFile(null);
      setErrorMessage(t(COPY.careers.fileTooLargeError));
      return;
    }
    setSelectedFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef) {
      fileInputRef.value = "";
    }
  };

  const resetForm = () => {
    setSubmittedResult(null);
    setName("");
    setEmail("");
    setPhone("");
    setRoleId("threading");
    setCenterLabel("");
    setMessage("");
    clearSelectedFile();
    setErrorMessage(null);
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;

    const file = selectedFile();
    if (!file) {
      setErrorMessage(t(COPY.careers.missingCvError));
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", name().trim());
      formData.append("email", email().trim());
      formData.append("phone", phone().trim());
      formData.append("role", t(COPY.careers.roles[roleId()]));
      if (centerLabel().trim()) {
        formData.append("centerLabel", centerLabel().trim());
      }
      if (message().trim()) {
        formData.append("message", message().trim());
      }
      formData.append("locale", locale());
      formData.append("cv", file);

      let result: CareerApplicationResponse;
      if (props.submitApplication) {
        result = await props.submitApplication(formData);
      } else {
        const baseUrl = stripTrailingSlashes(platform().apiBaseUrl?.trim() ?? "");
        const response = await fetch(`${baseUrl}/api/careers/apply`, {
          method: "POST",
          body: formData,
          credentials: "include",
        });
        const payload = (await response.json().catch(() => ({}))) as
          CareerApplicationResponse | { error?: string };
        if (!response.ok || !("submitted" in payload)) {
          throw new Error(
            "error" in payload && payload.error ? payload.error : t(COPY.careers.submitError),
          );
        }
        result = payload;
      }

      setSubmittedResult(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message ? err.message : t(COPY.careers.submitError),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.careers.seoTitle)}
        description={t(COPY.careers.seoDescription)}
        canonicalPath={getCareersBasePath(locale())}
        alternates={{ es: "/es/trabaja-con-nosotros", en: "/en/work-with-us" }}
      />

      {/* Dark Editorial Hero */}
      <section class="relative overflow-hidden bg-[#111111] py-12 text-white md:py-16">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/12 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.careers.title)}</span>
          </nav>

          <p class="mt-4 text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
            {t(COPY.careers.eyebrow)}
          </p>
          <h1 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-5xl">
            {t(COPY.careers.title)}
          </h1>
          <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.careers.subtitle)}
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left 5 cols: Studio Culture & Roles */}
          <div class="space-y-3 sm:space-y-6 lg:col-span-5">
            <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-7">
              <h2 class="font-display text-lg font-bold tracking-tight text-[#111111] uppercase">
                {t(COPY.careers.whyHeading)}
              </h2>
              <div class="mt-4 space-y-4">
                <For
                  each={[
                    { title: COPY.careers.perk1Title, body: COPY.careers.perk1Body },
                    { title: COPY.careers.perk2Title, body: COPY.careers.perk2Body },
                    { title: COPY.careers.perk3Title, body: COPY.careers.perk3Body },
                  ]}
                >
                  {(perk, idx) => (
                    <div class="flex gap-3.5">
                      <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#d3edc4] text-xs font-bold text-[#36671b] tabular-nums">
                        {idx() + 1}
                      </span>
                      <div>
                        <h3 class="text-sm font-semibold text-[#111111]">{t(perk.title)}</h3>
                        <p class="mt-0.5 text-xs leading-relaxed text-[#7d7d7d]">{t(perk.body)}</p>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </div>

            <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-7">
              <h2 class="font-display text-lg font-bold tracking-tight text-[#111111] uppercase">
                {t(COPY.careers.profilesHeading)}
              </h2>
              <ul class="mt-4 space-y-2.5 text-sm text-[#111111]">
                <For each={CAREERS_ROLE_IDS.filter((id) => id !== "other")}>
                  {(id) => (
                    <li class="flex items-center gap-2.5">
                      <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" />
                      <span class="text-xs font-medium text-stone-700 md:text-sm">
                        {t(COPY.careers.roles[id])}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </div>

          {/* Right 7 cols: Application Form + CV Upload */}
          <div class="lg:col-span-7">
            <Show
              when={!submittedResult()}
              fallback={
                <Show when={submittedResult()}>
                  {(res) => (
                    <div class="rounded-3xl border border-black/8 bg-white p-8 text-center shadow-md md:p-10">
                      <div class="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#d3edc4] text-2xl font-bold text-[#36671b]">
                        ✓
                      </div>
                      <h2 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                        {t(COPY.careers.successTitle)}
                      </h2>
                      <p class="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#555555]">
                        {t(COPY.careers.successBody)}
                      </p>

                      <div class="mx-auto mt-6 max-w-md rounded-2xl border border-stone-200 bg-[#fafafa] p-4 text-left text-xs">
                        <div class="flex items-center justify-between gap-3">
                          <span class="text-[#7d7d7d]">{t(COPY.careers.nameLabel)}</span>
                          <span class="font-semibold text-[#111111]">{res().name}</span>
                        </div>
                        <div class="mt-2 flex items-center justify-between gap-3">
                          <span class="text-[#7d7d7d]">{t(COPY.careers.fileAttachedLabel)}</span>
                          <span class="font-semibold text-[#36671b]">
                            {res().fileName} ({formatFileSize(res().fileSize)})
                          </span>
                        </div>
                      </div>

                      <div class="mt-7">
                        <Button variant="outline" onClick={resetForm}>
                          {t(COPY.careers.sendAnother)}
                        </Button>
                      </div>
                    </div>
                  )}
                </Show>
              }
            >
              <form
                onSubmit={handleSubmit}
                class="rounded-3xl border border-black/8 bg-white p-6 shadow-md md:p-8"
              >
                <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
                  {t(COPY.careers.formTitle)}
                </h2>
                <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.careers.formSubtitle)}</p>

                <Show when={errorMessage()}>
                  {(err) => (
                    <div
                      role="alert"
                      class="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                    >
                      {err()}
                    </div>
                  )}
                </Show>

                <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div class="sm:col-span-2">
                    <label
                      for="careers-name"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.nameLabel)} *
                    </label>
                    <input
                      id="careers-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name()}
                      onInput={(e) => setName(e.currentTarget.value)}
                      placeholder={t(COPY.careers.namePlaceholder)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="careers-email"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.emailLabel)} *
                    </label>
                    <input
                      id="careers-email"
                      type="email"
                      required
                      maxLength={160}
                      value={email()}
                      onInput={(e) => setEmail(e.currentTarget.value)}
                      placeholder="tu@email.com"
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="careers-phone"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.phoneLabel)} *
                    </label>
                    <input
                      id="careers-phone"
                      type="tel"
                      required
                      minLength={6}
                      maxLength={30}
                      value={phone()}
                      onInput={(e) => setPhone(e.currentTarget.value)}
                      placeholder="600 123 456"
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      for="careers-role"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.roleLabel)}
                    </label>
                    <select
                      id="careers-role"
                      value={roleId()}
                      onChange={(e) => setRoleId(e.currentTarget.value as CareersRoleId)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    >
                      <For each={CAREERS_ROLE_IDS}>
                        {(id) => <option value={id}>{t(COPY.careers.roles[id])}</option>}
                      </For>
                    </select>
                  </div>

                  <div>
                    <label
                      for="careers-center"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.centerLabel)}
                    </label>
                    <Suspense>
                      <select
                        id="careers-center"
                        value={centerLabel()}
                        onChange={(e) => setCenterLabel(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      >
                        <option value="">{t(COPY.careers.anyCenterOption)}</option>
                        <For each={centers()}>
                          {(center) => (
                            <option value={getCenterDisplayName(center)}>
                              {getCenterDisplayName(center)}
                            </option>
                          )}
                        </For>
                      </select>
                    </Suspense>
                  </div>

                  <div class="sm:col-span-2">
                    <label
                      for="careers-message"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.messageLabel)}
                    </label>
                    <textarea
                      id="careers-message"
                      rows={3}
                      maxLength={2000}
                      value={message()}
                      onInput={(e) => setMessage(e.currentTarget.value)}
                      placeholder={t(COPY.careers.messagePlaceholder)}
                      class="mt-1.5 w-full resize-y rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* CV Dropzone & File Input */}
                  <div class="sm:col-span-2">
                    <label
                      for="careers-cv"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.careers.cvLabel)} *
                    </label>

                    <input
                      ref={fileInputRef}
                      id="careers-cv"
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) => {
                        validateAndSetFile(e.currentTarget.files?.[0] ?? null);
                      }}
                      class="sr-only"
                    />

                    <Show
                      when={selectedFile()}
                      fallback={
                        <label
                          for="careers-cv"
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragActive(true);
                          }}
                          onDragLeave={() => setDragActive(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragActive(false);
                            validateAndSetFile(e.dataTransfer?.files?.[0] ?? null);
                          }}
                          class={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
                            dragActive()
                              ? "border-[#56ab29] bg-[#f5f9f2]"
                              : "border-stone-300 bg-[#fafafa] hover:border-[#56ab29] hover:bg-white"
                          }`}
                        >
                          <svg
                            class="h-7 w-7 text-[#56ab29]"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            aria-hidden="true"
                          >
                            <path d="M12 16V4" />
                            <path d="m7 9 5-5 5 5" />
                            <path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2" />
                          </svg>
                          <span class="mt-2.5 text-sm font-semibold text-[#111111]">
                            {t(COPY.careers.cvDropTitle)}
                          </span>
                          <span class="mt-1 text-xs text-[#7d7d7d]">
                            {t(COPY.careers.cvDropHint)}
                          </span>
                        </label>
                      }
                    >
                      {(file) => (
                        <div class="mt-1.5 flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/40 bg-[#f5f9f2] px-4 py-3">
                          <div class="min-w-0">
                            <div class="truncate text-sm font-semibold text-[#111111]">
                              {file().name}
                            </div>
                            <div class="text-xs text-[#36671b] tabular-nums">
                              {formatFileSize(file().size)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={clearSelectedFile}
                            class="shrink-0 cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-[#111111] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                          >
                            {t(COPY.careers.cvRemove)}
                          </button>
                        </div>
                      )}
                    </Show>
                  </div>
                </div>

                <div class="mt-6">
                  <Button
                    type="submit"
                    variant="brand"
                    disabled={submitting()}
                    class="w-full py-3.5 text-sm font-semibold"
                  >
                    {submitting() ? t(COPY.careers.submittingCta) : t(COPY.careers.submitCta)}
                  </Button>
                </div>
              </form>
            </Show>
          </div>
        </div>
      </section>
    </div>
  );
}
