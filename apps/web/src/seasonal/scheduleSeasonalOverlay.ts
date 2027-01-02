import { isSearchCrawlerUserAgent } from "@in-and-out/customer-ui";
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

interface OverlayTarget {
  mountMode: "homepage" | "banner";
  localThemeId: SeasonalThemeId;
  forced: boolean;
  nextKey: string;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function resolveOverlayTarget(options: SyncSeasonalOverlayOptions): OverlayTarget | null {
  const mountMode = resolveSeasonalMountMode(options.pathname);
  if (!mountMode) return null;

  const localThemeId = resolveSeasonalTheme({ search: options.search });
  if (!localThemeId) return null;

  const forced = isSeasonalThemeForced(options.search);
  if (!forced && prefersReducedMotion()) return null;

  const normalizedPath = stripTrailingSlashes(options.pathname.trim().toLowerCase()) || "/";
  const nextKey =
    mountMode === "homepage"
      ? `homepage:${localThemeId}`
      : `banner:${normalizedPath}:${localThemeId}`;

  return { mountMode, localThemeId, forced, nextKey };
}

async function resolveActiveSeasonalTheme(params: {
  forced: boolean;
  localThemeId: SeasonalThemeId;
  fetchActiveAnimation?: () => Promise<SeasonalThemeId | null>;
}): Promise<SeasonalThemeId | null> {
  if (params.forced || !params.fetchActiveAnimation) return params.localThemeId;
  if (!cachedRemoteAnimation) {
    cachedRemoteAnimation = params.fetchActiveAnimation().catch(() => undefined);
  }
  const remote = await cachedRemoteAnimation;
  // Fall back to local schedule only on network error (`undefined`); explicit `null` means disabled in Admin.
  return remote === undefined ? params.localThemeId : remote;
}

async function mountResolvedOverlay(params: {
  target: OverlayTarget;
  runGeneration: number;
  fetchActiveAnimation?: () => Promise<SeasonalThemeId | null>;
}): Promise<void> {
  const { target, runGeneration, fetchActiveAnimation } = params;
  const isStale = () => runGeneration !== generation;

  const activeThemeId = await resolveActiveSeasonalTheme({
    forced: target.forced,
    localThemeId: target.localThemeId,
    fetchActiveAnimation,
  });
  if (!activeThemeId || isStale()) return;

  let host: HTMLElement | undefined;
  if (target.mountMode === "banner") {
    const found = await waitForBannerHost(isStale);
    if (!found || isStale()) return;
    host = found;
  }

  const mod = await import("./mountSeasonalOverlay");
  loadedModule = mod;
  if (isStale()) {
    mod.unmountSeasonalOverlay();
    return;
  }
  lastMountedHost = host ?? null;
  await mod.mountSeasonalOverlay(activeThemeId, {
    respectReducedMotion: !target.forced,
    shouldAbort: isStale,
    host,
  });
}

function scheduleAfterLoadAndIdle(runGeneration: number, task: () => void): void {
  const scheduleWhenIdle = () => {
    if (runGeneration !== generation) return;
    const idleWin = window as IdleCallbackWindow;
    if (typeof idleWin.requestIdleCallback === "function") {
      const id = idleWin.requestIdleCallback(task, { timeout: 2500 });
      pendingCancel = () => idleWin.cancelIdleCallback?.(id);
    } else {
      const id = window.setTimeout(task, 1200);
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
  if (isSearchCrawlerUserAgent()) {
    teardownSeasonalOverlay();
    return;
  }

  const target = resolveOverlayTarget(options);
  if (!target) {
    teardownSeasonalOverlay();
    return;
  }

  if (desiredKey === target.nextKey) {
    return;
  }

  cancelPendingSchedule();
  // Immediately unmount when switching between homepage and banner modes, or when
  // the previously mounted banner element has been removed from the DOM.
  if (lastMountMode !== target.mountMode || (lastMountedHost && !lastMountedHost.isConnected)) {
    loadedModule?.unmountSeasonalOverlay();
    lastMountedHost = null;
  }
  lastMountMode = target.mountMode;
  desiredKey = target.nextKey;
  const runGeneration = ++generation;

  scheduleAfterLoadAndIdle(runGeneration, () => {
    pendingCancel = null;
    if (runGeneration !== generation) return;
    void mountResolvedOverlay({
      target,
      runGeneration,
      fetchActiveAnimation: options.fetchActiveAnimation,
    }).catch(() => {
      // Non-critical decorative embellishment: fail silently if chunk/endpoint cannot load.
    });
  });
}
