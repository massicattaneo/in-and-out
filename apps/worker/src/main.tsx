import { unregisterLegacyServiceWorkers } from "@in-and-out/ui";
import { render } from "solid-js/web";
import { WorkerApp } from "./App";

unregisterLegacyServiceWorkers();

render(() => <WorkerApp />, document.getElementById("root")!);
