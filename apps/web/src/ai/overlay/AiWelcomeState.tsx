import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { AiAppleIcon } from "@in-and-out/ui";
import { For } from "solid-js";

export interface AiWelcomeStateProps {
  locale: Locale;
  isEn: boolean;
  onSelectPrompt: (prompt: string) => void;
}

const STARTER_PROMPTS: Record<Locale, readonly string[]> = {
  es: [
    "Quiero reservar una cita para mañana",
    "¿Qué tratamiento facial me recomiendas para dar luminosidad?",
    "¿Qué bonos y packs tienen mejor ahorro?",
    "Horarios y direcciones de los centros en Málaga",
  ],
  en: [
    "I'd like to book an appointment for tomorrow",
    "Which facial treatment do you recommend for glowing skin?",
    "What bonus packs offer the best value?",
    "Opening hours and addresses of your centers in Málaga",
  ],
};

/** Empty-chat greeting and starter prompt suggestions for AI Mode. */
export function AiWelcomeState(props: AiWelcomeStateProps) {
  return (
    <div class="my-auto flex flex-col items-center py-3 text-center sm:py-8">
      <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#56ab29]/30 bg-white/85 shadow-[0_12px_32px_rgba(45,105,18,0.14)] backdrop-blur-md sm:mb-5 sm:h-16 sm:w-16">
        <AiAppleIcon class="h-7 w-7 sm:h-9 sm:w-9" />
      </div>

      <h1 class="text-2xl font-bold tracking-tight text-[#142010] sm:text-4xl">
        {props.isEn ? "How can we pamper you today?" : "¿En qué podemos cuidarte hoy?"}
      </h1>
      <p class="mt-2 max-w-xl text-sm text-[#283823] sm:mt-3 sm:text-base">
        {props.isEn
          ? "Ask about treatments, prices, bonus packs, skincare products, or our beauty centers in Málaga."
          : "Pregúntame sobre tratamientos, precios, bonos, cosmética, horarios o nuestros centros en Málaga."}
      </p>

      <div class="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2 sm:mt-8 sm:grid-cols-2 sm:gap-2.5">
        <For each={STARTER_PROMPTS[props.locale]}>
          {(prompt) => (
            <button
              type="button"
              onClick={() => props.onSelectPrompt(prompt)}
              class="group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#1c2e16]/12 bg-white/78 px-3.5 py-3 text-left text-sm font-medium text-[#142010] shadow-xs backdrop-blur-md transition-all hover:border-[#56ab29]/60 hover:bg-white hover:shadow-md sm:p-4"
            >
              <span>{prompt}</span>
              <span class="mt-0.5 shrink-0 text-[#2d6912] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100">
                →
              </span>
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
