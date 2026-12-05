import { hydrate } from "solid-js/web";
import { App } from "./app";

const apiBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:4000";

hydrate(() => <App apiBaseUrl={apiBaseUrl} />, document.getElementById("app")!);
