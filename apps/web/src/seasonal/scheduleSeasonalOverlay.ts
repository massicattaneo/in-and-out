import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  isSeasonalThemeForced,
  resolveSeasonalMountMode,
  resolveSeasonalTheme,
  type SeasonalThemeId,
} from "./resolveTheme";

type IdleCallbackWindow = Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

const BANNER_HOST_SELECTOR = '[data-seasonal-host="banner"]';
const BANNER_HOST_WAIT_TIMEOUT_MS = 8000;

let generation = 0;
let pendingCancel: (() => void) | null = null;
let loadedModule: typeof import("./mountSeasonalOverlay") | null = null;
let desiredKey: string | null = null;
let lastMountMode: "homepage" | "banner" | null = null;
let lastMountedHost: HTMLElement | null = null;
let cachedRemoteAnimation: Promise<SeasonalThemeId | null | undefined> | null = null;

function cancelPendingSchedule(): void {
  pendingCancel?.();
  pendingCancel = null;
}

function findBannerHost(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(BANNER_HOST_SELECTOR);
  for (const el of candidates) {
    if (el.isConnected) {
      return el;
    }
  }
  return null;
}

function waitForBannerHost(isAborted: () => boolean): Promise<HTMLElement | null> {
  const existing = findBannerHost();
  if (existing) return Promise.resolve(existing);

  if (typeof MutationObserver === "undefined" || !document.body) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (host: HTMLElement | null) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      window.clearTimeout(timeoutId);
      resolve(host);
    };

    const observer = new MutationObserver(() => {
      if (isAborted()) {
        finish(null);
        return;
      }
      const found = findBannerHost();
      if (found) {
        finish(found);
      }
    });

    const timeoutId = window.setTimeout(() => {
      finish(isAborted() ? null : findBannerHost());
    }, BANNER_HOST_WAIT_TIMEOUT_MS);

    observer.observe(document.body, { childList: true, subtree: true });
  });
}

export function teardownSeasonalOverlay(): void {
  generation += 1;
  desiredKey = null;
  lastMountMode = null;
  lastMountedHost = null;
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
 * - Runs full-viewport on the homepage (`/`, `/es`, `/en`) and bounded inside
 *   the dark `[data-seasonal-host="banner"]` header on catalog pages.
 * - Strictly deferred until after `window.load` + main-thread idle so it adds
 *   zero blocking time to initial FCP/LCP/hydration.
 * - Queries `seasonal.animation` (cached per session, fetched only when a
 *   seasonal window is active and not forced via `?season=...`).
 * - Immediately tears down when navigating to non-seasonal pages (e.g. booking, legal).
 */
export function syncSeasonalOverlay(options: SyncSeasonalOverlayOptions): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const mountMode = resolveSeasonalMountMode(options.pathname);
  if (!mountMode) {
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

  const normalizedPath = stripTrailingSlashes(options.pathname.trim().toLowerCase()) || "/";
  const nextKey =
    mountMode === "homepage"
      ? `homepage:${localThemeId}`
      : `banner:${normalizedPath}:${localThemeId}`;

  if (desiredKey === nextKey) {
    return;
  }

  cancelPendingSchedule();
  // Immediately unmount when switching between homepage and banner modes, or when
  // the previously mounted banner element has been removed from the DOM.
  if (lastMountMode !== mountMode || (lastMountedHost && !lastMountedHost.isConnected)) {
    loadedModule?.unmountSeasonalOverlay();
    lastMountedHost = null;
  }
  lastMountMode = mountMode;
  desiredKey = nextKey;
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
      .then(async (activeThemeId) => {
        if (!activeThemeId || runGeneration !== generation) return;

        let host: HTMLElement | undefined;
        if (mountMode === "banner") {
          const found = await waitForBannerHost(() => runGeneration !== generation);
          if (!found || runGeneration !== generation) return;
          host = found;
        }

        const mod = await import("./mountSeasonalOverlay");
        loadedModule = mod;
        if (runGeneration !== generation) {
          mod.unmountSeasonalOverlay();
          return;
        }
        lastMountedHost = host ?? null;
        return mod.mountSeasonalOverlay(activeThemeId, {
          respectReducedMotion: !forced,
          shouldAbort: () => runGeneration !== generation,
          host,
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
