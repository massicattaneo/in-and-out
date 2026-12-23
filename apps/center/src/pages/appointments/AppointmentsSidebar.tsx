import type {
  DesktopBookingEvent,
  DesktopBookingProcess,
  DesktopBookingsDayResponse,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";
import { MiniCalendar } from "../MiniCalendar";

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
      <MiniCalendar selectedDate={props.selectedDate} onSelectDate={props.onSelectDate} />

      <Show when={!props.isWorker && props.schedule}>
        {(schedule) => (
          <>
            {/* Center visibility checkboxes */}
            <div class="border-b border-white/10 px-3 py-2.5">
              <div class="mb-1.5 text-[10px] font-semibold tracking-wider text-stone-400 uppercase">
                Centros
              </div>
              <div class="flex flex-wrap gap-x-3 gap-y-1.5 md:flex-col">
                <For each={schedule().centers}>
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
            </div>

            {/* Processes palette or EventTrash drop zone */}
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
          </>
        )}
      </Show>
    </aside>
  );
}
