export interface AiChatComposerProps {
  isEn: boolean;
  input: string;
  sending: boolean;
  onInput: (value: string) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onSubmit: () => void;
  onInputRef: (element: HTMLTextAreaElement) => void;
}

/** Bottom sticky prompt composer bar for the AI Mode concierge overlay. */
export function AiChatComposer(props: AiChatComposerProps) {
  return (
    <div class="shrink-0 bg-gradient-to-t from-[#0d0e0d] via-[#0d0e0d]/95 to-transparent px-2 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
        class="mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-white/15 bg-[#171a17]/95 p-2 pl-4 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all focus-within:border-[#d3ff00]/55 focus-within:shadow-[0_0_0_3px_rgba(211,255,0,0.1)]"
      >
        <textarea
          ref={(el) => props.onInputRef(el)}
          rows={1}
          value={props.input}
          onInput={(event) => props.onInput(event.currentTarget.value)}
          onKeyDown={(event) => props.onKeyDown(event)}
          disabled={props.sending}
          maxLength={1000}
          placeholder={props.isEn ? "Ask about In&Out Belleza…" : "Pregunta sobre In&Out Belleza…"}
          class="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-base leading-6 text-white placeholder-stone-400 focus:outline-none disabled:opacity-60 sm:text-[15px]"
        />
        <button
          type="submit"
          disabled={props.sending || !props.input.trim()}
          aria-label={props.isEn ? "Send message" : "Enviar mensaje"}
          class="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#d3ff00] text-[#111111] shadow-[0_0_16px_rgba(211,255,0,0.28)] transition-all hover:scale-105 hover:bg-[#e1ff4d] disabled:scale-100 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-stone-500 disabled:shadow-none"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 5l7 7-7 7" />
          </svg>
        </button>
      </form>
      <p class="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-stone-500">
        {props.isEn
          ? "AI Mode uses live catalog data from In&Out Belleza."
          : "AI Mode utiliza datos reales del catálogo de In&Out Belleza."}
      </p>
    </div>
  );
}
