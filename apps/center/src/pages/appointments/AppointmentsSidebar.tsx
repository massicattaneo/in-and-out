import type {
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingsDayResponse,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { MiniCalendar } from "../MiniCalendar";

const CENTERS_EXPANDED_STORAGE_KEY = "inout.center.citas.centersExpanded";

function readStoredCentersExpanded(): boolean {
  try {
    return window.localStorage.getItem(CENTERS_EXPANDED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeStoredCentersExpanded(expanded: boolean): void {
  try {
    window.localStorage.setItem(CENTERS_EXPANDED_STORAGE_KEY, expanded ? "true" : "false");
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function CenterVisibilitySection(props: {
  centers: DesktopBookingsDayResponse["centers"];
  visibleCenters: readonly string[];
  onToggleCenter: (centerId: string) => void;
}) {
  const [expanded, setExpanded] = createSignal(readStoredCentersExpanded());

  const activeCenters = createMemo(() =>
    props.centers.filter((c) => props.visibleCenters.includes(c.id)),
  );

  const toggleExpanded = () => {
    const next = !expanded();
    setExpanded(next);
    writeStoredCentersExpanded(next);
  };

  return (
    <div class="border-b border-white/10 px-3 py-2">
      <button
        type="button"
        aria-expanded={expanded()}
        onClick={toggleExpanded}
        class="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[10px] font-semibold tracking-wider text-stone-400 uppercase transition hover:text-stone-200"
      >
        <span>Centros</span>
        <span class="flex min-w-0 items-center gap-1.5">
          <Show when={!expanded() && activeCenters().length > 0}>
            <span class="flex items-center gap-1 normal-case tracking-normal">
              <For each={activeCenters()}>
                {(center) => (
                  <span
                    title={center.label}
                    class="inline-block h-2 w-2 rounded-full border border-white/30"
                    style={{ "background-color": center.color }}
                  />
                )}
              </For>
              <span class="truncate text-[11px] font-medium text-stone-300">
                {activeCenters().length === 1
                  ? activeCenters()[0]!.label
                  : `${activeCenters().length}/${props.centers.length}`}
              </span>
            </span>
          </Show>
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            class={`h-3.5 w-3.5 shrink-0 text-stone-400 transition-transform duration-150 ${
              expanded() ? "rotate-180" : ""
            }`}
          >
            <path
              fill-rule="evenodd"
              d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
              clip-rule="evenodd"
            />
          </svg>
        </span>
      </button>

      <Show when={expanded()}>
        <div class="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 pb-0.5 md:flex-col">
          <For each={props.centers}>
            {(center) => {
              const checked = () => props.visibleCenters.includes(center.id);
              return (
                <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-200 select-none">
                  <input
                    type="checkbox"
                    checked={checked()}
                    onChange={() => props.onToggleCenter(center.id)}
                    class="h-3.5 w-3.5 cursor-pointer rounded accent-[#56ab29]"
                  />
                  <span
                    class="inline-block h-2.5 w-2.5 rounded-full border border-white/30"
                    style={{ "background-color": center.color }}
                  />
                  <span>{center.label}</span>
                </label>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}

export interface AppointmentsSidebarProps {
  selectedDate: string;
  onSelectDate: (nextDate: string) => void;
  isWorker: boolean;
  schedule: DesktopBookingsDayResponse | null;
  visibleCenters: readonly string[];
  onToggleCenter: (centerId: string) => void;
  draggingEvent: DesktopBookingEvent | null;
  onStartTemplateDrag: (template: DesktopBookingProcess) => void;
  onEndTemplateDrag: () => void;
  onDropEventInTrash: (ev: DesktopBookingEvent) => void;
}

export function AppointmentsSidebar(props: AppointmentsSidebarProps) {
  const [trashHover, setTrashHover] = createSignal(false);

  return (
    <aside
      aria-label="Controles de citas"
      class="flex shrink-0 flex-col border-b border-white/10 bg-[#111111] text-white md:h-full md:w-[276px] md:border-r md:border-b-0"
    >
      <Show when={!props.isWorker && props.schedule}>
        {(schedule) => (
          <CenterVisibilitySection
            centers={schedule().centers}
            visibleCenters={props.visibleCenters}
            onToggleCenter={props.onToggleCenter}
          />
        )}
      </Show>

      <MiniCalendar selectedDate={props.selectedDate} onSelectDate={props.onSelectDate} />

      <Show when={!props.isWorker && props.schedule}>
        {(schedule) => (
          /* Processes palette or EventTrash drop zone */
          <div class="desktop-dark-scroll hidden min-h-0 flex-1 overflow-y-auto p-2.5 md:block">
              <Show
                when={props.draggingEvent}
                fallback={
                  <div aria-label="Procesos" class="flex flex-wrap gap-1.5">
                    <For each={schedule().processes}>
                      {(template) => (
                        <span
                          draggable={true}
                          onDragStart={(e) => {
                            e.dataTransfer?.setData("text/plain", String(template.processId));
                            props.onStartTemplateDrag(template);
                          }}
                          onDragEnd={() => {
                            props.onEndTemplateDrag();
                          }}
                          title={template.summary}
                          class={`inline-flex cursor-grab items-center rounded-full px-2.5 py-1 text-[11px] font-medium shadow-xs active:cursor-grabbing process-color-${template.processId}`}
                        >
                          {template.summary}
                        </span>
                      )}
                    </For>
                  </div>
                }
              >
                {(draggedEvent) => (
                  <div
                    data-testid="citas-event-trash"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setTrashHover(true);
                    }}
                    onDragLeave={() => setTrashHover(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      const ev = draggedEvent();
                      setTrashHover(false);
                      props.onDropEventInTrash(ev);
                    }}
                    class={`flex h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition ${
                      trashHover()
                        ? "border-rose-400 bg-rose-500/20 text-rose-200"
                        : "border-stone-500 bg-white/[0.04] text-stone-300"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" class="h-8 w-8" fill="currentColor" aria-hidden="true">
                      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
                    </svg>
                    <span class="mt-2 text-xs font-medium">Suelta aquí para eliminar la cita</span>
                  </div>
                )}
              </Show>
            </div>
        )}
      </Show>
    </aside>
  );
}
