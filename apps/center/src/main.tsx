import { unregisterLegacyServiceWorkers } from "@in-and-out/ui";
import { render } from "solid-js/web";
import { DesktopApp } from "./App";

unregisterLegacyServiceWorkers();

render(() => <DesktopApp />, document.getElementById("root")!);
