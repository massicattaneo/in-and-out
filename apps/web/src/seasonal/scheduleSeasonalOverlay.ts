import {
  isSeasonalHomepagePath,
  isSeasonalThemeForced,
  resolveSeasonalTheme,
  type SeasonalThemeId,
} from "./resolveTheme";

type IdleCallbackWindow = Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

let generation = 0;
let pendingCancel: (() => void) | null = null;
let loadedModule: typeof import("./mountSeasonalOverlay") | null = null;
let desiredTheme: SeasonalThemeId | null = null;
let cachedRemoteAnimation: Promise<SeasonalThemeId | null | undefined> | null = null;

function cancelPendingSchedule(): void {
  pendingCancel?.();
  pendingCancel = null;
}

export function teardownSeasonalOverlay(): void {
  generation += 1;
  desiredTheme = null;
  cancelPendingSchedule();
  loadedModule?.unmountSeasonalOverlay();
}

export interface SyncSeasonalOverlayOptions {
  pathname: string;
  search: string;
  fetchActiveAnimation?: () => Promise<SeasonalThemeId | null>;
}

/**
 * Synchronizes the seasonal canvas overlay with the current route.
 * - Only runs on the homepage (`/`, `/es`, `/en`).
 * - Strictly deferred until after `window.load` + main-thread idle so it adds
 *   zero blocking time to initial FCP/LCP/hydration.
 * - Queries `seasonal.animation` (cached per session, fetched only when a
 *   seasonal window is active and not forced via `?season=...`).
 * - Immediately tears down when navigating away from the homepage.
 */
export function syncSeasonalOverlay(options: SyncSeasonalOverlayOptions): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  if (!isSeasonalHomepagePath(options.pathname)) {
    teardownSeasonalOverlay();
    return;
  }

  const localThemeId = resolveSeasonalTheme({ search: options.search });
  if (!localThemeId) {
    teardownSeasonalOverlay();
    return;
  }

  const forced = isSeasonalThemeForced(options.search);
  if (
    !forced &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    teardownSeasonalOverlay();
    return;
  }

  if (desiredTheme === localThemeId) {
    return;
  }

  cancelPendingSchedule();
  desiredTheme = localThemeId;
  const runGeneration = ++generation;

  const loadOverlay = () => {
    pendingCancel = null;
    if (runGeneration !== generation) return;

    const resolveActiveTheme = async (): Promise<SeasonalThemeId | null> => {
      if (forced || !options.fetchActiveAnimation) return localThemeId;
      if (!cachedRemoteAnimation) {
        cachedRemoteAnimation = options.fetchActiveAnimation().catch(() => undefined);
      }
      const remote = await cachedRemoteAnimation;
      // Fall back to local schedule only on network error (`undefined`); explicit `null` means disabled in Admin.
      return remote === undefined ? localThemeId : remote;
    };

    void resolveActiveTheme()
      .then((activeThemeId) => {
        if (!activeThemeId || runGeneration !== generation) return;
        return import("./mountSeasonalOverlay").then((mod) => {
          loadedModule = mod;
          if (runGeneration !== generation) {
            mod.unmountSeasonalOverlay();
            return;
          }
          return mod.mountSeasonalOverlay(activeThemeId, {
            respectReducedMotion: !forced,
            shouldAbort: () => runGeneration !== generation,
          });
        });
      })
      .catch(() => {
        // Non-critical decorative embellishment: fail silently if chunk/endpoint cannot load.
      });
  };

  const scheduleWhenIdle = () => {
    if (runGeneration !== generation) return;
    const idleWin = window as IdleCallbackWindow;
    if (typeof idleWin.requestIdleCallback === "function") {
      const id = idleWin.requestIdleCallback(loadOverlay, { timeout: 2500 });
      pendingCancel = () => idleWin.cancelIdleCallback?.(id);
    } else {
      const id = window.setTimeout(loadOverlay, 1200);
      pendingCancel = () => window.clearTimeout(id);
    }
  };

  if (document.readyState === "complete") {
    scheduleWhenIdle();
  } else {
    window.addEventListener("load", scheduleWhenIdle, { once: true });
    pendingCancel = () => window.removeEventListener("load", scheduleWhenIdle);
  }
}
