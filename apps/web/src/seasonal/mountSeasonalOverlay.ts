import { createCanvasOverlayEngine, type OverlayController } from "./engine";
import type { SeasonalThemeId } from "./resolveTheme";
import type { SeasonalThemeRenderer, ViewportState } from "./types";

let activeController: OverlayController | null = null;
let activeTheme: SeasonalThemeId | null = null;
let activeHost: HTMLElement | null = null;

export function unmountSeasonalOverlay(): void {
  activeController?.destroy();
  activeController = null;
  activeTheme = null;
  activeHost = null;
}

async function loadThemeFactory(
  themeId: SeasonalThemeId,
): Promise<(viewport: ViewportState) => SeasonalThemeRenderer> {
  switch (themeId) {
    case "newyear":
      return (await import("./themes/newyear")).createNewYearTheme;
    case "snow":
      return (await import("./themes/snow")).createSnowTheme;
    case "hearts":
      return (await import("./themes/hearts")).createHeartsTheme;
    case "womensday":
      return (await import("./themes/womensday")).createWomensDayTheme;
    case "spring":
      return (await import("./themes/spring")).createSpringTheme;
    case "easter":
      return (await import("./themes/easter")).createEasterTheme;
    case "mothersday":
      return (await import("./themes/mothersday")).createMothersDayTheme;
    case "sanjuan":
      return (await import("./themes/sanjuan")).createSanJuanTheme;
    case "ferragosto":
      return (await import("./themes/ferragosto")).createFerragostoTheme;
    case "halloween":
      return (await import("./themes/halloween")).createHalloweenTheme;
    case "blackfriday":
      return (await import("./themes/blackfriday")).createBlackFridayTheme;
  }
}

export async function mountSeasonalOverlay(
  themeId: SeasonalThemeId,
  options: {
    respectReducedMotion?: boolean;
    shouldAbort?: () => boolean;
    host?: HTMLElement;
  } = {},
): Promise<OverlayController | null> {
  const nextHost = options.host ?? null;
  if (
    activeController &&
    activeTheme === themeId &&
    activeHost === nextHost &&
    (nextHost === null || nextHost.isConnected)
  ) {
    return activeController;
  }

  unmountSeasonalOverlay();

  const createRenderer = await loadThemeFactory(themeId);
  if (options.shouldAbort?.()) return null;
  if (nextHost && !nextHost.isConnected) return null;

  activeTheme = themeId;
  activeHost = nextHost;
  activeController = createCanvasOverlayEngine(themeId, createRenderer, {
    respectReducedMotion: options.respectReducedMotion,
    host: options.host,
  });
  return activeController;
}
