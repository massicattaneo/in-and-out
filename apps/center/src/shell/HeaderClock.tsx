import { A } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount } from "solid-js";

interface MadridClockParts {
  hours: string;
  minutes: string;
  seconds: string;
  colonVisible: boolean;
  weekdayLabel: string;
  dayNumber: string;
  monthLabel: string;
  fullDateLabel: string;
}

type SegmentId = "a" | "b" | "c" | "d" | "e" | "f" | "g";

const SEGMENT_POLYGONS: Record<SegmentId, string> = {
  a: "4.4,1.5 19.6,1.5 17.3,5.5 6.7,5.5",
  b: "22.5,3.8 22.5,18.3 20.7,20.1 18.5,17.9 18.5,6.5",
  c: "22.5,23.7 22.5,38.2 18.5,35.5 18.5,24.1 20.7,21.9",
  d: "6.7,36.5 17.3,36.5 19.6,40.5 4.4,40.5",
  e: "1.5,23.7 3.3,21.9 5.5,24.1 5.5,35.5 1.5,38.2",
  f: "1.5,3.8 5.5,6.5 5.5,17.9 3.3,20.1 1.5,18.3",
  g: "4.3,21 6.5,19 17.5,19 19.7,21 17.5,23 6.5,23",
};

const ALL_SEGMENTS: readonly SegmentId[] = ["a", "b", "c", "d", "e", "f", "g"];

const DIGIT_SEGMENTS: Record<string, ReadonlySet<SegmentId>> = {
  "0": new Set(["a", "b", "c", "d", "e", "f"]),
  "1": new Set(["b", "c"]),
  "2": new Set(["a", "b", "d", "e", "g"]),
  "3": new Set(["a", "b", "c", "d", "g"]),
  "4": new Set(["b", "c", "f", "g"]),
  "5": new Set(["a", "c", "d", "f", "g"]),
  "6": new Set(["a", "c", "d", "e", "f", "g"]),
  "7": new Set(["a", "b", "c"]),
  "8": new Set(["a", "b", "c", "d", "e", "f", "g"]),
  "9": new Set(["a", "b", "c", "d", "f", "g"]),
};

const MADRID_TIME_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour12: false,
});

function capitalizeSpanish(value: string): string {
  return value ? value[0]!.toUpperCase() + value.slice(1) : value;
}

function readMadridClockParts(nowMs: number): MadridClockParts {
  const parts = MADRID_TIME_FORMATTER.formatToParts(new Date(nowMs));
  const hours = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minutes = parts.find((p) => p.type === "minute")?.value ?? "00";
  const seconds = parts.find((p) => p.type === "second")?.value ?? "00";
  const weekdayLabel = capitalizeSpanish(parts.find((p) => p.type === "weekday")?.value ?? "");
  const dayNumber = parts.find((p) => p.type === "day")?.value ?? "";
  const rawMonth = parts.find((p) => p.type === "month")?.value ?? "";
  const monthLabel = capitalizeSpanish(rawMonth);

  return {
    hours,
    minutes,
    seconds,
    colonVisible: Number(seconds) % 2 === 0,
    weekdayLabel,
    dayNumber,
    monthLabel,
    fullDateLabel: `${weekdayLabel}, ${dayNumber} de ${rawMonth}`,
  };
}

function SevenSegmentDigit(props: { digit: string; height: number; muted?: boolean }) {
  const active = () => DIGIT_SEGMENTS[props.digit] ?? DIGIT_SEGMENTS["0"]!;
  const width = () => Math.round((props.height * 26) / 42);
  const litFill = () => (props.muted ? "#6ec542" : "#78ea3f");
  const unlitFill = () => (props.muted ? "rgba(120, 234, 63, 0.08)" : "rgba(120, 234, 63, 0.11)");

  return (
    <svg
      viewBox="0 0 28 42"
      width={width()}
      height={props.height}
      aria-hidden="true"
      class="shrink-0 overflow-visible"
    >
      <g transform="translate(3, 0) skewX(-7)">
        <For each={ALL_SEGMENTS}>
          {(seg) => {
            const isLit = () => active().has(seg);
            return (
              <polygon
                points={SEGMENT_POLYGONS[seg]}
                fill={isLit() ? litFill() : unlitFill()}
                style={
                  isLit()
                    ? {
                        filter: props.muted
                          ? "drop-shadow(0 0 1.8px rgba(120,234,63,0.35))"
                          : "drop-shadow(0 0 3px rgba(120,234,63,0.55))",
                      }
                    : undefined
                }
              />
            );
          }}
        </For>
      </g>
    </svg>
  );
}

function SevenSegmentColon(props: { lit: boolean }) {
  const fill = () => (props.lit ? "#78ea3f" : "rgba(120, 234, 63, 0.16)");
  const glow = () => (props.lit ? "drop-shadow(0 0 3px rgba(120,234,63,0.65))" : undefined);

  return (
    <svg viewBox="0 0 10 42" width="7" height="22" aria-hidden="true" class="shrink-0">
      <g transform="translate(1.5, 0) skewX(-7)">
        <rect x="2.6" y="11" width="3.8" height="3.8" rx="0.8" fill={fill()} style={{ filter: glow() }} />
        <rect x="2.6" y="27.2" width="3.8" height="3.8" rx="0.8" fill={fill()} style={{ filter: glow() }} />
      </g>
    </svg>
  );
}

function CalendarDayBadge(props: {
  dayNumber: string;
  weekdayLabel: string;
  monthLabel: string;
  fullDateLabel: string;
}) {
  return (
    <A
      href="/clientes"
      title={`${props.fullDateLabel} — Ver citas de hoy`}
      aria-label={`Hoy: ${props.fullDateLabel}`}
      class="hidden h-9 cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] pr-3 pl-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition hover:border-[#56ab29]/50 hover:bg-white/[0.08] lg:inline-flex"
    >
      <svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true" class="shrink-0">
        <rect
          x="2"
          y="4.5"
          width="24"
          height="21.5"
          rx="5"
          fill="#181817"
          stroke="rgba(255,255,255,0.18)"
          stroke-width="1"
        />
        <path
          d="M2.5 9.5 C2.5 6.8 4.7 5 7.2 5 L20.8 5 C23.3 5 25.5 6.8 25.5 9.5 L25.5 11.2 L2.5 11.2 Z"
          fill="#56ab29"
        />
        <rect
          x="7.5"
          y="2"
          width="2.6"
          height="5.2"
          rx="1.3"
          fill="#e7e5e4"
          stroke="#111111"
          stroke-width="0.7"
        />
        <rect
          x="17.9"
          y="2"
          width="2.6"
          height="5.2"
          rx="1.3"
          fill="#e7e5e4"
          stroke="#111111"
          stroke-width="0.7"
        />
        <text
          x="14"
          y="22.4"
          text-anchor="middle"
          fill="#ffffff"
          font-family="HelveticaNeue, ui-sans-serif, system-ui, sans-serif"
          font-size="13.5"
          font-weight="500"
        >
          {props.dayNumber}
        </text>
      </svg>
      <span class="flex translate-y-[0.5px] flex-col justify-center gap-[2px] leading-none">
        <span class="font-display text-[15px] leading-[0.95] font-medium tracking-[0.01em] text-[#f5f5f4]">
          {props.weekdayLabel}
        </span>
        <span class="text-[10px] leading-none font-medium tracking-[0.02em] text-stone-400">
          {props.monthLabel}
        </span>
      </span>
    </A>
  );
}

/** Retro bedside alarm-clock 7-segment LED live Madrid time display with today's calendar tile. */
export function HeaderClock() {
  const [clock, setClock] = createSignal<MadridClockParts>(readMadridClockParts(Date.now()));

  onMount(() => {
    const id = window.setInterval(() => {
      setClock(readMadridClockParts(Date.now()));
    }, 1000);
    onCleanup(() => window.clearInterval(id));
  });

  const isoTime = () => `${clock().hours}:${clock().minutes}:${clock().seconds}`;

  return (
    <div class="inline-flex items-center gap-2.5 select-none">
      <CalendarDayBadge
        dayNumber={clock().dayNumber}
        weekdayLabel={clock().weekdayLabel}
        monthLabel={clock().monthLabel}
        fullDateLabel={clock().fullDateLabel}
      />

      <time
        dateTime={isoTime()}
        aria-label={`Hora actual ${clock().hours}:${clock().minutes}`}
        data-testid="header-clock"
        class="inline-flex h-9 items-end gap-[3px] rounded-lg border border-white/12 bg-[#070a06] px-2.5 py-[6px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.06)]"
      >
        <div class="flex items-center gap-[2px]">
          <SevenSegmentDigit digit={clock().hours[0] ?? "0"} height={22} />
          <SevenSegmentDigit digit={clock().hours[1] ?? "0"} height={22} />
        </div>
        <SevenSegmentColon lit={clock().colonVisible} />
        <div class="flex items-center gap-[2px]">
          <SevenSegmentDigit digit={clock().minutes[0] ?? "0"} height={22} />
          <SevenSegmentDigit digit={clock().minutes[1] ?? "0"} height={22} />
        </div>
        <div class="ml-1 flex items-center gap-[1.5px] pb-[0.5px] opacity-80">
          <SevenSegmentDigit digit={clock().seconds[0] ?? "0"} height={13} muted />
          <SevenSegmentDigit digit={clock().seconds[1] ?? "0"} height={13} muted />
        </div>
      </time>
    </div>
  );
}
