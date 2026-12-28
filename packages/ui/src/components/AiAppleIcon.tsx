import { createUniqueId } from "solid-js";

export type AiAppleIconMotion = "idle" | "hero" | "thinking" | "static";

export interface AiAppleIconProps {
  class?: string;
  /** Controls the robot-apple micro-animation: subtle blink & leaf sway (`idle`), graceful float (`hero`), curious nod (`thinking`), or none (`static`). */
  motion?: AiAppleIconMotion;
}

/** Stylized robot-apple AI mascot with two leaf-hair tufts, robotic side pods, glowing eyes, and a friendly smile. */
export function AiAppleIcon(props: AiAppleIconProps) {
  const uid = createUniqueId();
  const bodyGradId = `inout-bot-body-${uid}`;
  const leafGradId = `inout-bot-leaf-${uid}`;
  const visorGradId = `inout-bot-visor-${uid}`;

  const motion = () => props.motion ?? "idle";
  const isAnimated = () => motion() !== "static";
  const rootMotionClass = () => {
    if (motion() === "hero") return "animate-applebot-hero";
    if (motion() === "thinking") return "animate-applebot-thinking";
    return "";
  };

  return (
    <svg
      viewBox="0 0 64 64"
      preserveAspectRatio="xMidYMid meet"
      class={`shrink-0 overflow-visible ${rootMotionClass()} ${props.class ?? "h-4 w-4"}`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bodyGradId} x1="15%" y1="95%" x2="85%" y2="10%">
          <stop offset="0%" stop-color="#2e7a12" />
          <stop offset="52%" stop-color="#56ab29" />
          <stop offset="100%" stop-color="#b8f522" />
        </linearGradient>
        <linearGradient id={leafGradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#56ab29" />
          <stop offset="100%" stop-color="#d3ff00" />
        </linearGradient>
        <linearGradient id={visorGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#1c221c" />
          <stop offset="100%" stop-color="#0b0e0b" />
        </linearGradient>
      </defs>

      {/* Two leaf tufts styled like playful robot hair */}
      <path
        class={isAnimated() ? "animate-applebot-leaf-left" : undefined}
        d="M31.5 17.5 C28.5 10.5 22.5 6.5 16.5 8 C18 13.5 23.5 17 31.5 17.5 Z"
        fill={`url(#${leafGradId})`}
      />
      <path
        class={isAnimated() ? "animate-applebot-leaf-right" : undefined}
        d="M32.5 17.5 C34.5 9.5 41.5 4.5 48.5 6.5 C46.5 13 40.5 17 32.5 17.5 Z"
        fill={`url(#${leafGradId})`}
      />

      {/* Robotic ear pods on left & right sides */}
      <rect x="4.5" y="29" width="5" height="12" rx="2.5" fill="#56ab29" />
      <rect x="54.5" y="29" width="5" height="12" rx="2.5" fill="#9ae622" />

      {/* Stylized geometric robot-apple head with subtle top & bottom apple dimples */}
      <path
        d="M32 19.5 C27 16 18 16 13.5 21 C9.5 25.5 9 33 10.5 42 C12 50 17.5 57 24.5 57.5 C27.8 57.8 30 56 32 55.2 C34 56 36.2 57.8 39.5 57.5 C46.5 57 52 50 53.5 42 C55 33 54.5 25.5 50.5 21 C46 16 37 16 32 19.5 Z"
        fill={`url(#${bodyGradId})`}
        stroke="#d3ff00"
        stroke-opacity="0.35"
        stroke-width="1.4"
        stroke-linejoin="round"
      />

      {/* Dark OLED robot faceplate / visor */}
      <rect
        x="15.5"
        y="25.5"
        width="33"
        height="22.5"
        rx="9.5"
        fill={`url(#${visorGradId})`}
        stroke="#d3ff00"
        stroke-opacity="0.55"
        stroke-width="1.4"
      />

      {/* Glowing robot eyes with subtle tech glint & natural periodic blink */}
      <g class={isAnimated() ? "animate-applebot-eyes" : undefined}>
        <rect x="21.5" y="30.5" width="5.5" height="7" rx="2.75" fill="#d3ff00" />
        <rect x="37" y="30.5" width="5.5" height="7" rx="2.75" fill="#d3ff00" />
        <circle cx="23.2" cy="32.4" r="1" fill="#ffffff" fill-opacity="0.85" />
        <circle cx="38.7" cy="32.4" r="1" fill="#ffffff" fill-opacity="0.85" />
      </g>

      {/* Friendly glowing robot smile */}
      <path
        d="M25.5 41.2 Q32 45.8 38.5 41.2"
        stroke="#d3ff00"
        stroke-width="2.6"
        stroke-linecap="round"
      />
    </svg>
  );
}
