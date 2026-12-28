import type { DesktopCommunicationCenterOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface CommunicationComposerPanelProps {
  centers: readonly DesktopCommunicationCenterOption[];
  templateKey: string;
  isCustomEmail: boolean;
  customSubject: string;
  customHtml: string;
  sendSuccess: string | null;
  hasClientEmail: boolean;
  canSend: boolean;
  sending: boolean;
  hasSelectedHistory: boolean;
  onTemplateChange: (nextKey: string) => void;
  onCustomSubjectInput: (value: string) => void;
  onCustomHtmlInput: (value: string) => void;
  onRequestSend: () => void;
  onShowDraftPreview: () => void;
}

/** Middle column allowing staff to pick an email template or compose a custom message. */
export function CommunicationComposerPanel(props: CommunicationComposerPanelProps) {
  return (
    <div class="flex min-h-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-4 shadow-xs lg:col-span-4 xl:col-span-4">
      <div class="border-b border-stone-200 pb-2.5">
        <h2 class="text-sm font-semibold text-stone-900">Nueva comunicación</h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Selecciona una plantilla o redacta un correo personalizado.
        </p>
      </div>

      <div class="mt-3 flex flex-col gap-3">
        <div>
          <label
            for="communication-template-select"
            class="block text-[11px] font-semibold text-stone-600 uppercase"
          >
            Plantilla de correo
          </label>
          <select
            id="communication-template-select"
            value={props.templateKey}
            onChange={(e) => props.onTemplateChange(e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          >
            <For each={props.centers}>
              {(center) => (
                <option value={`googleReview:${center.id}`}>
                  Valoración centro &quot;{center.label}&quot;
                </option>
              )}
            </For>
            <option value="atRiskEmail">Clienta en riesgo (Te echamos de menos)</option>
            <option value="privacyEmail">Informativa privacidad</option>
            <option value="customEmail">Comunicación personalizada</option>
          </select>
        </div>

        <Show when={props.isCustomEmail}>
          <div class="space-y-2.5">
            <div>
              <label
                for="communication-custom-subject"
                class="block text-[11px] font-semibold text-stone-600 uppercase"
              >
                Asunto *
              </label>
              <input
                id="communication-custom-subject"
                type="text"
                value={props.customSubject}
                onInput={(e) => props.onCustomSubjectInput(e.currentTarget.value)}
                placeholder="Ej. Confirmación de tu tratamiento"
                class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                for="communication-custom-body"
                class="block text-[11px] font-semibold text-stone-600 uppercase"
              >
                Mensaje (texto o HTML básico) *
              </label>
              <textarea
                id="communication-custom-body"
                rows={8}
                value={props.customHtml}
                onInput={(e) => props.onCustomHtmlInput(e.currentTarget.value)}
                placeholder="Escribe el contenido del correo..."
                class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
              />
            </div>
          </div>
        </Show>

        <Show when={props.sendSuccess}>
          {(msg) => (
            <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
              {msg()}
            </p>
          )}
        </Show>

        <Show when={!props.hasClientEmail}>
          <p class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            El cliente no tiene email registrado. Pulsa «Editar» para añadir una dirección de correo
            antes de enviar.
          </p>
        </Show>

        <div class="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={!props.canSend}
            onClick={() => props.onRequestSend()}
            class="w-full cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.sending ? "Enviando..." : "Enviar"}
          </button>

          <Show when={props.hasSelectedHistory}>
            <button
              type="button"
              onClick={() => props.onShowDraftPreview()}
              class="w-full cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
            >
              Ver vista previa del borrador
            </button>
          </Show>
        </div>
      </div>
    </div>
  );
}
