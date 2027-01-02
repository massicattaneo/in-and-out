import { unregisterLegacyServiceWorkers } from "@in-and-out/ui";
import { render } from "solid-js/web";
import { AdminApp } from "./App";

unregisterLegacyServiceWorkers();

render(() => <AdminApp />, document.getElementById("root")!);
