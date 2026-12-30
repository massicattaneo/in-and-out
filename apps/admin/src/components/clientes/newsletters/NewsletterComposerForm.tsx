import type {
  NewsletterAudienceEstimateOutput,
  NewsletterAudienceSegment,
} from "@in-and-out/domain";
import { Show } from "solid-js";
import { NewsletterAudienceSelector } from "./NewsletterAudienceSelector";
import type { NewsletterCenterOption } from "./newsletterFormatting";

export interface NewsletterComposerFormProps {
  subject: string;
  onSubjectInput: (value: string) => void;
  sendFromDate: string;
  onSendFromDateInput: (value: string) => void;
  headline: string;
  onHeadlineInput: (value: string) => void;
  body: string;
  onBodyInput: (value: string) => void;
  imageUrl: string;
  onImageUrlInput: (value: string) => void;
  ctaLabel: string;
  onCtaLabelInput: (value: string) => void;
  ctaUrl: string;
  onCtaUrlInput: (value: string) => void;
  segment: NewsletterAudienceSegment;
  onSelectSegment: (segment: NewsletterAudienceSegment) => void;
  centerIndex: number;
  onSelectCenterIndex: (index: number) => void;
  centers: ReadonlyArray<NewsletterCenterOption>;
  estimate: NewsletterAudienceEstimateOutput | null;
  loadingEstimate: boolean;
  testEmail: string;
  onTestEmailInput: (value: string) => void;
  canSubmit: boolean;
  sendingTest: boolean;
  scheduling: boolean;
  onSendTest: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

interface NewsletterOptionalMediaFieldsProps {
  imageUrl: string;
  onImageUrlInput: (value: string) => void;
  ctaLabel: string;
  onCtaLabelInput: (value: string) => void;
  ctaUrl: string;
  onCtaUrlInput: (value: string) => void;
}

function NewsletterOptionalMediaFields(props: NewsletterOptionalMediaFieldsProps) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div>
        <label for="nl-img" class="block text-xs font-semibold text-stone-700">
          URL de imagen (opcional)
        </label>
        <input
          id="nl-img"
          type="url"
          value={props.imageUrl}
          onInput={(e) => props.onImageUrlInput(e.currentTarget.value)}
          placeholder="https://..."
          class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label for="nl-cta-label" class="block text-xs font-semibold text-stone-700">
          Texto botón (opcional)
        </label>
        <input
          id="nl-cta-label"
          type="text"
          value={props.ctaLabel}
          onInput={(e) => props.onCtaLabelInput(e.currentTarget.value)}
          placeholder="Ej. Reservar cita"
          class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label for="nl-cta-url" class="block text-xs font-semibold text-stone-700">
          Enlace botón (opcional)
        </label>
        <input
          id="nl-cta-url"
          type="url"
          value={props.ctaUrl}
          onInput={(e) => props.onCtaUrlInput(e.currentTarget.value)}
          placeholder="https://www.inandoutbelleza.es/..."
          class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </div>
  );
}

export function NewsletterComposerForm(props: NewsletterComposerFormProps) {
  return (
    <form
      onSubmit={(e) => props.onSubmit(e)}
      class="space-y-4 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-7"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div>
          <h2 class="text-sm font-semibold text-stone-950">Nueva Campaña de Newsletter</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            La cola se envía automáticamente cada día a las 08:00 en bloques seguros.
          </p>
        </div>
        <Show when={props.estimate}>
          {(est) => (
            <span class="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700">
              Canal: <strong>{est().provider.toUpperCase()}</strong> · máx. {est().dailyLimit}
              /día
            </span>
          )}
        </Show>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="nl-subject" class="block text-xs font-semibold text-stone-700">
            Asunto del email *
          </label>
          <input
            id="nl-subject"
            type="text"
            required
            value={props.subject}
            onInput={(e) => props.onSubjectInput(e.currentTarget.value)}
            placeholder="Ej. Promoción de Primavera en In&Out Belleza"
            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="nl-date" class="block text-xs font-semibold text-stone-700">
            Fecha inicio de envío *
          </label>
          <input
            id="nl-date"
            type="date"
            required
            value={props.sendFromDate}
            onInput={(e) => props.onSendFromDateInput(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label for="nl-headline" class="block text-xs font-semibold text-stone-700">
          Titular principal *
        </label>
        <input
          id="nl-headline"
          type="text"
          required
          value={props.headline}
          onInput={(e) => props.onHeadlineInput(e.currentTarget.value)}
          placeholder="Ej. ¡Tu momento de cuidado te espera!"
          class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="nl-body" class="block text-xs font-semibold text-stone-700">
          Contenido del mensaje *
        </label>
        <textarea
          id="nl-body"
          rows={6}
          required
          value={props.body}
          onInput={(e) => props.onBodyInput(e.currentTarget.value)}
          placeholder="Escribe el texto de la newsletter. Usa líneas en blanco para separar párrafos..."
          class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs leading-relaxed text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <NewsletterOptionalMediaFields
        imageUrl={props.imageUrl}
        onImageUrlInput={(value) => props.onImageUrlInput(value)}
        ctaLabel={props.ctaLabel}
        onCtaLabelInput={(value) => props.onCtaLabelInput(value)}
        ctaUrl={props.ctaUrl}
        onCtaUrlInput={(value) => props.onCtaUrlInput(value)}
      />

      <NewsletterAudienceSelector
        segment={props.segment}
        onSelectSegment={(seg) => props.onSelectSegment(seg)}
        centerIndex={props.centerIndex}
        onSelectCenterIndex={(idx) => props.onSelectCenterIndex(idx)}
        centers={props.centers}
        estimate={props.estimate}
        loadingEstimate={props.loadingEstimate}
      />

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="email"
            value={props.testEmail}
            onInput={(e) => props.onTestEmailInput(e.currentTarget.value)}
            placeholder="tu-email@ejemplo.com"
            class="w-48 rounded-xl border border-stone-300 px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
          <button
            type="button"
            disabled={!props.canSubmit || !props.testEmail.trim() || props.sendingTest}
            onClick={() => props.onSendTest()}
            class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.sendingTest ? "Enviando..." : "Enviar prueba"}
          </button>
        </div>

        <button
          type="submit"
          disabled={
            !props.canSubmit || props.scheduling || (props.estimate?.totalRecipients ?? 0) === 0
          }
          class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.scheduling ? "Programando..." : "Programar campaña"}
        </button>
      </div>
    </form>
  );
}
