import { generateHydrationScript, renderToStringAsync } from "solid-js/web";
import { App } from "./app";

export async function render(): Promise<{ head: string; html: string }> {
  const html = await renderToStringAsync(() => <App />);
  const head = generateHydrationScript();
  return { head, html };
}
