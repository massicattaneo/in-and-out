import { Show } from "solid-js";

export interface InOutLogoProps {
  tone?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  class?: string;
}

const sizeMap = {
  sm: { icon: "h-7 w-7", word: "text-xl", sub: "text-[10px]" },
  md: { icon: "h-9 w-9", word: "text-2xl", sub: "text-[11px]" },
  lg: { icon: "h-11 w-11", word: "text-3xl", sub: "text-xs" },
} as const;

/** Brand mark and wordmark for In&Out Centro Belleza. */
export function InOutLogo(props: InOutLogoProps) {
  const tone = () => props.tone ?? "dark";
  const size = () => sizeMap[props.size ?? "md"];
  const showSubtitle = () => props.showSubtitle ?? true;
  const textColor = () => (tone() === "light" ? "text-[#eeeeee]" : "text-[#111111]");
  const subColor = () => (tone() === "light" ? "text-stone-400" : "text-[#7d7d7d]");

  return (
    <span
      class={`inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap select-none ${props.class ?? ""}`}
    >
      <svg
        viewBox="0 0 4510 5190"
        preserveAspectRatio="xMidYMid meet"
        class={`${size().icon} shrink-0 text-[#56ab29]`}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M1557 5180 c-202 -25 -423 -141 -610 -319 -86 -82 -245 -260 -342 -381 -143 -180 -291 -436 -394 -683 -60 -146 -138 -393 -166 -531 -53 -253 -55 -564 -5 -794 74 -348 257 -660 510 -874 157 -132 298 -203 486 -244 109 -23 365 -24 494 0 256 45 530 150 792 303 l67 39 124 -61 c210 -104 411 -161 604 -172 197 -11 359 30 589 147 322 164 478 314 623 598 141 277 189 527 178 917 -6 217 -21 329 -67 500 -77 290 -201 515 -469 850 -228 285 -435 476 -610 564 -102 52 -167 65 -288 59 -83 -5 -116 -12 -213 -48 -227 -83 -263 -93 -350 -98 -118 -6 -181 12 -374 108 -89 44 -195 88 -236 99 -88 23 -247 33 -343 21z" />
        <path d="M2330 1558 c-24 -96 -85 -269 -130 -371 -120 -269 -384 -651 -649 -940 -57 -63 -81 -97 -81 -114 0 -32 87 -123 118 -123 46 0 286 283 419 494 85 134 228 422 288 576 26 69 51 129 55 133 4 4 10 -29 14 -75 51 -611 465 -986 1093 -992 83 0 154 2 158 6 11 11 -97 207 -199 363 -132 201 -238 329 -410 500 -173 172 -286 257 -463 346 l-122 62 6 73 6 73 -38 15 c-52 22 -53 21 -65 -26z" />
      </svg>
      <span class="flex flex-col leading-none">
        <span class={`font-display font-bold tracking-tight ${size().word} ${textColor()}`}>
          In<span class="text-[#56ab29]">&amp;</span>Out
        </span>
        <Show when={showSubtitle()}>
          <span
            class={`font-display mt-0.5 tracking-[0.14em] uppercase ${size().sub} ${subColor()}`}
          >
            Centro Belleza
          </span>
        </Show>
      </span>
    </span>
  );
}
