import { CAREERS_ROLE_IDS, type CareersRoleId } from "@in-and-out/domain/careers";
import { Button } from "@in-and-out/ui";
import { For, Show, Suspense } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import { CareerCvDropzone } from "./CareerCvDropzone";
import type { CareerApplicationState } from "./createCareerApplicationState";

export interface CareerApplicationFormProps {
  state: CareerApplicationState;
}

function CareerApplicantContactFields(props: CareerApplicationFormProps) {
  const { t } = useLocale();

  return (
    <>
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
          value={props.state.name()}
          onInput={(e) => props.state.setName(e.currentTarget.value)}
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
          value={props.state.email()}
          onInput={(e) => props.state.setEmail(e.currentTarget.value)}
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
          value={props.state.phone()}
          onInput={(e) => props.state.setPhone(e.currentTarget.value)}
          placeholder="600 123 456"
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>
    </>
  );
}

function CareerPositionPreferenceFields(props: CareerApplicationFormProps) {
  const { t } = useLocale();
  const { centers } = useCenters();

  return (
    <>
      <div>
        <label
          for="careers-role"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.careers.roleLabel)}
        </label>
        <select
          id="careers-role"
          value={props.state.roleId()}
          onChange={(e) => props.state.setRoleId(e.currentTarget.value as CareersRoleId)}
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
            value={props.state.centerLabel()}
            onChange={(e) => props.state.setCenterLabel(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
          >
            <option value="">{t(COPY.careers.anyCenterOption)}</option>
            <For each={centers()}>
              {(center) => (
                <option value={getCenterDisplayName(center)}>{getCenterDisplayName(center)}</option>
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
          value={props.state.message()}
          onInput={(e) => props.state.setMessage(e.currentTarget.value)}
          placeholder={t(COPY.careers.messagePlaceholder)}
          class="mt-1.5 w-full resize-y rounded-xl border border-stone-300 bg-[#fafafa] px-4 py-2.5 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>
    </>
  );
}

export function CareerApplicationForm(props: CareerApplicationFormProps) {
  const { t } = useLocale();

  return (
    <form
      onSubmit={(e) => props.state.handleSubmit(e)}
      class="rounded-3xl border border-black/8 bg-white p-6 shadow-md md:p-8"
    >
      <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
        {t(COPY.careers.formTitle)}
      </h2>
      <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.careers.formSubtitle)}</p>

      <Show when={props.state.errorMessage()}>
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
        <CareerApplicantContactFields state={props.state} />
        <CareerPositionPreferenceFields state={props.state} />
        <CareerCvDropzone state={props.state} />
      </div>

      <div class="mt-6">
        <Button
          type="submit"
          variant="brand"
          disabled={props.state.submitting()}
          class="w-full py-3.5 text-sm font-semibold"
        >
          {props.state.submitting() ? t(COPY.careers.submittingCta) : t(COPY.careers.submitCta)}
        </Button>
      </div>
    </form>
  );
}
