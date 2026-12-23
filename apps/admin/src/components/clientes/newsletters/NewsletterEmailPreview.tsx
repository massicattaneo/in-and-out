import { For, Show } from "solid-js";

export interface NewsletterEmailPreviewProps {
  subject: string;
  headline: string;
  imageUrl: string;
  bodyParagraphs: ReadonlyArray<string>;
  ctaLabel: string;
  ctaUrl: string;
}

export function NewsletterEmailPreview(props: NewsletterEmailPreviewProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-5">
      <div class="mb-3 flex items-center justify-between border-b border-stone-100 pb-2">
        <h3 class="text-xs font-semibold tracking-wide text-stone-500 uppercase">
          Vista previa del email
        </h3>
        <span class="truncate text-xs text-stone-400">{props.subject.trim() || "Sin asunto"}</span>
      </div>

      <div class="overflow-hidden rounded-xl border border-stone-200 bg-[#f4f4f2] p-3">
        <div class="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <div class="bg-[#141414] px-5 py-3.5 text-white">
            <div class="text-xs font-bold tracking-wider">IN&amp;OUT BELLEZA</div>
            <div class="text-[10px] text-stone-400">Málaga</div>
          </div>
          <Show when={props.imageUrl.trim()}>
            <img
              src={props.imageUrl.trim()}
              alt="Vista previa"
              class="max-h-44 w-full object-cover"
            />
          </Show>
          <div class="space-y-2.5 p-5">
            <h4 class="text-base font-bold text-stone-950">
              {props.headline.trim() || "Titular de tu newsletter"}
            </h4>
            <p class="text-xs text-stone-600">Hola María,</p>
            <Show
              when={props.bodyParagraphs.length > 0}
              fallback={
                <p class="text-xs text-stone-400 italic">
                  El contenido del mensaje aparecerá aquí mientras escribes...
                </p>
              }
            >
              <For each={props.bodyParagraphs}>
                {(p) => (
                  <p class="text-xs leading-relaxed whitespace-pre-line text-stone-700">{p}</p>
                )}
              </For>
            </Show>
            <Show when={props.ctaLabel.trim() && props.ctaUrl.trim()}>
              <div class="pt-2">
                <span class="inline-block rounded-lg bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white">
                  {props.ctaLabel.trim()}
                </span>
              </div>
            </Show>
          </div>
          <div class="border-t border-stone-100 bg-stone-50 px-5 py-3 text-[10px] text-stone-500">
            Recibes este correo porque estás suscrita a In&amp;Out Belleza.{" "}
            <span class="underline">Darse de baja</span>.
          </div>
        </div>
      </div>
    </div>
  );
}
