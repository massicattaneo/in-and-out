import { For, Show } from "solid-js";

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <For each={parts}>
      {(part) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return <strong class="font-semibold text-white">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return <em class="text-stone-200 italic">{part.slice(1, -1)}</em>;
        }
        return part;
      }}
    </For>
  );
}

function getListItemClass(isSubItem: boolean, hasNested: boolean, index: number): string {
  if (isSubItem) {
    return "pl-4 text-[14.5px] leading-[1.65] text-stone-300";
  }
  if (hasNested) {
    return `${index > 0 ? "pt-2.5" : ""} leading-[1.65] text-white`;
  }
  return "flex items-start gap-2.5 leading-[1.7] text-stone-100/95";
}

function AiMarkdownList(props: { lines: string[] }) {
  const hasNested = () => props.lines.some((line) => /^\s{2,}[-*•]\s+/.test(line));

  return (
    <ul class={hasNested() ? "space-y-1.5" : "space-y-2"}>
      <For each={props.lines}>
        {(rawLine, idx) => {
          const isSubItem = /^\s{2,}[-*•]\s+/.test(rawLine);
          const content = rawLine.trim().replace(/^[-*•]\s+/, "");
          return (
            <li class={getListItemClass(isSubItem, hasNested(), idx())}>
              <Show when={!isSubItem && !hasNested()}>
                <span aria-hidden="true" class="shrink-0 text-[#d3ff00]/75 select-none">
                  —
                </span>
              </Show>
              <span class="min-w-0 flex-1">{renderInlineMarkdown(content)}</span>
            </li>
          );
        }}
      </For>
    </ul>
  );
}

function AiReplyBlock(props: { block: string }) {
  const rawLines = () => props.block.split("\n").filter((line) => line.trim().length > 0);
  const isHeading = () => {
    const lines = rawLines();
    return lines.length === 1 && /^#{1,3}\s+/.test(lines[0]!.trim());
  };
  const isList = () => {
    const lines = rawLines();
    return lines.length > 0 && lines.every((line) => /^\s*[-*•]\s+/.test(line));
  };

  return (
    <Show
      when={!isHeading()}
      fallback={
        <h3 class="pt-1 text-base font-semibold tracking-tight text-[#e8ff75]">
          {renderInlineMarkdown(
            rawLines()[0]!
              .trim()
              .replace(/^#{1,3}\s+/, ""),
          )}
        </h3>
      }
    >
      <Show when={!isList()} fallback={<AiMarkdownList lines={rawLines()} />}>
        <p class="leading-[1.72] text-stone-100/95">
          <For each={rawLines()}>
            {(line, lineIdx) => (
              <>
                <Show when={lineIdx() > 0}>
                  <br />
                </Show>
                {renderInlineMarkdown(line.trim())}
              </>
            )}
          </For>
        </p>
      </Show>
    </Show>
  );
}

/** Renders structured markdown blocks (headings, bullet lists, inline emphasis) for assistant replies. */
export function AiFormattedReply(props: { text: string }) {
  const blocks = () => props.text.split(/\n{2,}/).filter((block) => block.trim().length > 0);

  return (
    <div class="space-y-3.5">
      <For each={blocks()}>{(block) => <AiReplyBlock block={block} />}</For>
    </div>
  );
}
