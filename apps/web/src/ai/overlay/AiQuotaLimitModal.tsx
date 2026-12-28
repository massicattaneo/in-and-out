import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import { AiAppleIcon } from "@in-and-out/ui";
import { onCleanup, onMount, Show } from "solid-js";

export interface AiQuotaLimitModalProps {
  open: boolean;
  locale: Locale;
  disabledUntil?: string | null;
  onAcknowledge: () => void;
}

function formatResetDateTime(disabledUntil: string | null | undefined, locale: Locale): string | null {
  if (!disabledUntil) return null;
  const parsedMs = Date.parse(disabledUntil);
  if (!Number.isFinite(parsedMs)) return null;

  const target = new Date(parsedMs);
  const now = new Date();
  const langTag = locale === "en" ? "en-GB" : "es-ES";
  const sameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();

  const timeText = new Intl.DateTimeFormat(langTag, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(target);

  if (sameDay) {
    return locale === "en" ? `today at ${timeText}` : `hoy a las ${timeText}`;
  }

  const dateText = new Intl.DateTimeFormat(langTag, {
    day: "numeric",
    month: "short",
  }).format(target);
  return locale === "en" ? `${dateText} at ${timeText}` : `${dateText} a las ${timeText}`;
}

/** Friendly notice shown when Gemini hits a quota limit during an active AI Mode session. */
export function AiQuotaLimitModal(props: AiQuotaLimitModalProps) {
  const isEn = () => props.locale === "en";
  const resetLabel = () => formatResetDateTime(props.disabledUntil, props.locale);

  onMount(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open) {
        event.stopPropagation();
        props.onAcknowledge();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown, true));
  });

  return (
    <Show when={props.open}>
      <div
        class="animate-backdrop-in fixed inset-0 z-[60] flex items-center justify-center bg-[#142010]/45 p-4 backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            props.onAcknowledge();
          }
        }}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="ai-quota-modal-title"
          aria-describedby="ai-quota-modal-desc"
          class="animate-card-swap w-full max-w-md overflow-hidden rounded-3xl border border-[#1c2e16]/15 bg-white text-[#142010] shadow-2xl"
        >
          <div class="relative overflow-hidden border-b border-[#1c2e16]/10 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_55%,#c8e0bd_100%)] px-6 py-5">
            <div class="flex items-center gap-3.5">
              <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#56ab29]/25 bg-white/90 shadow-xs">
                <AiAppleIcon motion="idle" class="h-7 w-7" />
              </div>
              <div>
                <p class="text-[11px] font-bold tracking-[0.16em] text-[#2d6912] uppercase">
                  AI Mode
                </p>
                <h2 id="ai-quota-modal-title" class="mt-0.5 text-lg font-bold text-[#142010]">
                  {isEn()
                    ? "Temporarily paused due to high demand"
                    : "Pausado temporalmente por alta demanda"}
                </h2>
              </div>
            </div>
          </div>

          <div class="space-y-4 px-6 py-5">
            <p id="ai-quota-modal-desc" class="text-sm leading-relaxed text-[#283823]">
              {isEn()
                ? "Our AI assistant has temporarily reached its usage limit. You can continue browsing treatments, booking appointments, and shopping normally on the website."
                : "Nuestro asistente IA ha alcanzado temporalmente su límite de uso. Puedes seguir consultando tratamientos, reservando cita y comprando con normalidad en la web."}
            </p>

            <Show when={resetLabel()}>
              {(label) => (
                <div class="rounded-2xl border border-[#56ab29]/25 bg-[#f2f8ef] px-4 py-3 text-xs text-[#1f4d0c]">
                  <span class="font-semibold">
                    {isEn() ? "Available again automatically:" : "Disponible de nuevo automáticamente:"}
                  </span>{" "}
                  <span class="font-bold">{label()}</span>
                </div>
              )}
            </Show>

            <button
              type="button"
              onClick={() => props.onAcknowledge()}
              class="w-full cursor-pointer rounded-2xl bg-[#56ab29] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#3f821c]"
            >
              {isEn() ? "Got it · Back to website" : "Entendido · Volver a la web"}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
