import type { JSX } from "solid-js";

export interface PageHeroBannerProps {
  /** Enables seasonal canvas overlays (e.g. snow, spring petals) on catalog headers. */
  seasonalHost?: boolean;
  /** Padding and extra section classes (defaults to `"py-14 md:py-16"`). */
  class?: string;
  children: JSX.Element;
}

export interface BotanicalSageBackdropProps {
  /** Extra classes for the foliage SVG container (e.g. `max-w-[75%]` on compact cards). */
  foliageClass?: string;
}

/** Sunlit sage daylight glows and soft out-of-focus botanical foliage matching `hero-beauty.jpg`. */
export function BotanicalSageBackdrop(props: BotanicalSageBackdropProps) {
  return (
    <>
      <div
        class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_90%_12%,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0)_56%)] print:hidden"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -top-24 -right-20 h-96 w-96 rounded-full bg-[#56ab29]/22 blur-3xl print:hidden"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-[#78a865]/22 blur-3xl print:hidden"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -top-16 -left-16 h-72 w-72 rounded-full bg-white/55 blur-3xl print:hidden"
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 600 320"
        fill="none"
        aria-hidden="true"
        class={`pointer-events-none absolute top-0 right-0 h-full w-auto opacity-[0.22] blur-[3px] select-none print:hidden ${
          props.foliageClass ?? "max-w-[65%]"
        }`}
      >
        <path
          d="M470 -20 C455 55, 430 120, 392 185"
          stroke="#487835"
          stroke-width="3"
          stroke-linecap="round"
        />
        <ellipse cx="425" cy="48" rx="44" ry="18" transform="rotate(-28 425 48)" fill="#5d8f47" />
        <ellipse cx="486" cy="76" rx="48" ry="19" transform="rotate(24 486 76)" fill="#4d7d39" />
        <ellipse cx="388" cy="112" rx="46" ry="18" transform="rotate(-34 388 112)" fill="#66994f" />
        <ellipse cx="458" cy="144" rx="52" ry="20" transform="rotate(18 458 144)" fill="#568840" />
        <ellipse cx="364" cy="176" rx="42" ry="17" transform="rotate(-22 364 176)" fill="#6fa157" />
        <ellipse cx="536" cy="196" rx="58" ry="24" transform="rotate(-18 536 196)" fill="#4e7e3a" />
        <ellipse cx="568" cy="116" rx="44" ry="18" transform="rotate(-40 568 116)" fill="#5f9149" />
        <ellipse cx="496" cy="252" rx="54" ry="21" transform="rotate(14 496 252)" fill="#6a9c52" />
      </svg>
    </>
  );
}

/**
 * Shared botanical sunlit sage-green page header matching the homepage hero portrait backdrop
 * (`hero-beauty.jpg`), with soft diffused foliage shadows and warm daylight highlights.
 */
export function PageHeroBanner(props: PageHeroBannerProps) {
  return (
    <section
      data-seasonal-host={props.seasonalHost ? "banner" : undefined}
      class={`relative overflow-hidden border-b border-[#1c2e16]/10 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] text-[#142010] print:border-0 print:bg-white print:bg-none print:text-[#111111] ${
        props.class ?? "py-14 md:py-16"
      }`}
    >
      <BotanicalSageBackdrop />
      {props.children}
    </section>
  );
}
