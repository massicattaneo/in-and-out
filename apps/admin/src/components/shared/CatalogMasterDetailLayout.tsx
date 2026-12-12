import { type JSX, Show } from "solid-js";

export interface CatalogMasterDetailLayoutProps {
  hasSelection: boolean;
  onClearSelection?: () => void;
  sidebar: JSX.Element;
  detail: JSX.Element;
  detailFooter?: JSX.Element;
  emptyState: JSX.Element;
  sidebarWidthClass?: string;
}

export function CatalogMasterDetailLayout(props: CatalogMasterDetailLayoutProps) {
  return (
    <div class="flex h-full min-h-0 flex-col bg-[#eeeeee] lg:flex-row">
      <aside
        class={`flex min-h-0 shrink-0 flex-col border-b border-stone-200 bg-white lg:border-r lg:border-b-0 ${
          props.sidebarWidthClass ?? "lg:w-80 xl:w-96"
        } ${props.hasSelection ? "hidden lg:flex" : "flex flex-1 lg:flex-none"}`}
      >
        {props.sidebar}
      </aside>

      <section
        class={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
          props.hasSelection ? "flex" : "hidden lg:flex"
        }`}
      >
        <Show when={props.hasSelection} fallback={props.emptyState}>
          <Show when={props.onClearSelection}>
            {(onBack) => (
              <div class="flex items-center border-b border-stone-200 bg-white px-4 py-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => onBack()()}
                  class="cursor-pointer text-xs font-semibold text-[#36671b] hover:underline"
                >
                  ← Volver a la lista
                </button>
              </div>
            )}
          </Show>
          <div class="min-h-0 flex-1 overflow-y-auto">{props.detail}</div>
          <Show when={props.detailFooter}>{(footer) => footer()}</Show>
        </Show>
      </section>
    </div>
  );
}
