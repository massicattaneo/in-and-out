import { RouterContext } from "@solidjs/router";
import { createEffect, onCleanup, onMount, useContext, type ParentProps } from "solid-js";
import { isServer } from "solid-js/web";
import { createRouteTitleTransitionController } from "../routeTitleTransition";

export function RouteTitleTransitionMain(props: ParentProps) {
  const router = useContext(RouterContext);
  let mainRef: HTMLElement | undefined;

  if (router && !isServer) {
    const controller = createRouteTitleTransitionController();
    let prevPathname: string | undefined;

    const unsubscribe = router.beforeLeave.subscribe({
      location: router.location,
      navigate: router.navigatorFactory(),
      listener: (e) => {
        if (e.defaultPrevented) return;
        if (typeof e.to === "string") {
          try {
            const targetUrl = new URL(e.to, window.location.origin);
            if (targetUrl.pathname === e.from.pathname) return;
          } catch {
            return;
          }
        }
        controller.captureOutgoing(mainRef);
      },
    });

    createEffect(() => {
      const pathname = router.location.pathname;
      const routing = router.isRouting();
      if (prevPathname === undefined) {
        prevPathname = pathname;
        return;
      }
      if (pathname !== prevPathname && !routing) {
        prevPathname = pathname;
        controller.playIncoming(mainRef);
      }
    });

    onMount(() => {
      if (!mainRef) return;
      mainRef.addEventListener("click", controller.captureClickedCardImage, true);
      onCleanup(() => {
        mainRef?.removeEventListener("click", controller.captureClickedCardImage, true);
      });
    });

    onCleanup(() => {
      unsubscribe();
      controller.dispose();
    });
  }

  return (
    <main
      ref={(el) => {
        mainRef = el;
      }}
      class="flex-1"
    >
      {props.children}
    </main>
  );
}
