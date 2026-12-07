import { hydrate } from "solid-js/web";
import { App } from "./app";

declare global {
  interface Window {
    __INOUT_API_BASE__?: string;
  }
}

const apiBaseUrl =
  window.__INOUT_API_BASE__ ?? (import.meta.env.VITE_API_URL || window.location.origin);

hydrate(() => <App apiBaseUrl={apiBaseUrl} />, document.getElementById("app")!);
