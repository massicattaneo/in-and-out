import { createEffect, createSignal, Show } from "solid-js";

export interface RichTextEditorProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
}

export function RichTextEditor(props: RichTextEditorProps) {
  const [mode, setMode] = createSignal<"visual" | "html">("visual");
  let editorRef: HTMLDivElement | undefined;

  createEffect(() => {
    if (mode() !== "visual" || !editorRef) return;
    if (editorRef.innerHTML !== props.value) {
      editorRef.innerHTML = props.value;
    }
  });

  const applyCommand = (command: string, commandValue?: string) => {
    if (mode() !== "visual" || !editorRef) return;
    editorRef.focus();
    try {
      document.execCommand(command, false, commandValue);
      props.onChange(editorRef.innerHTML);
    } catch {
      // Fallback safely in environments where execCommand is unavailable.
    }
  };

  const handleInsertLink = () => {
    if (mode() !== "visual" || !editorRef) return;
    const url = window.prompt("URL del enlace (https://...):", "https://");
    if (!url || !/^https?:\/\//i.test(url.trim())) return;
    applyCommand("createLink", url.trim());
  };

  return (
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <Show when={props.label}>
          <label
            for={props.id}
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            {props.label}
          </label>
        </Show>

        <div class="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode("visual")}
            class={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
              mode() === "visual"
                ? "bg-white text-stone-900 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            Visual
          </button>
          <button
            type="button"
            onClick={() => setMode("html")}
            class={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition ${
              mode() === "html"
                ? "bg-white text-stone-900 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            HTML
          </button>
        </div>
      </div>

      <div class="overflow-hidden rounded-xl border border-stone-300 bg-white focus-within:border-[#56ab29] focus-within:ring-2 focus-within:ring-[#56ab29]/20">
        <Show when={mode() === "visual"}>
          <div class="flex flex-wrap items-center gap-1 border-b border-stone-200 bg-stone-50 px-2 py-1.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("bold")}
              title="Negrita"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-bold text-stone-700 hover:bg-stone-200/70"
            >
              B
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("italic")}
              title="Cursiva"
              class="cursor-pointer rounded-md px-2 py-1 text-xs italic text-stone-700 hover:bg-stone-200/70"
            >
              I
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("insertUnorderedList")}
              title="Lista con viñetas"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-200/70"
            >
              • Lista
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("insertOrderedList")}
              title="Lista numerada"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-200/70"
            >
              1. Lista
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertLink}
              title="Insertar enlace"
              class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-200/70"
            >
              Enlace
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyCommand("removeFormat")}
              title="Limpiar formato"
              class="ml-auto cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 hover:bg-stone-200/70 hover:text-stone-800"
            >
              Limpiar
            </button>
          </div>
          <div
            ref={editorRef}
            id={props.id}
            contentEditable
            role="textbox"
            aria-multiline="true"
            aria-label={props.label ?? "Descripción"}
            onInput={(e) => props.onChange(e.currentTarget.innerHTML)}
            class="min-h-36 max-h-80 overflow-y-auto px-3 py-2.5 text-sm text-stone-900 focus:outline-none [&_a]:text-[#36671b] [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
          />
        </Show>

        <Show when={mode() === "html"}>
          <textarea
            id={props.id}
            rows={7}
            value={props.value}
            placeholder={props.placeholder ?? "<p>Descripción...</p>"}
            onInput={(e) => props.onChange(e.currentTarget.value)}
            class="w-full resize-y bg-stone-50/40 px-3 py-2.5 font-mono text-xs text-stone-800 focus:outline-none"
          />
        </Show>
      </div>
    </div>
  );
}
