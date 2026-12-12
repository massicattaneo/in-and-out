import { createCanvasOverlayEngine, type OverlayController } from "./engine";
import type { SeasonalThemeId } from "./resolveTheme";
import type { SeasonalThemeRenderer, ViewportState } from "./types";

let activeController: OverlayController | null = null;
let activeTheme: SeasonalThemeId | null = null;

export function unmountSeasonalOverlay(): void {
  activeController?.destroy();
  activeController = null;
  activeTheme = null;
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
  options: { respectReducedMotion?: boolean; shouldAbort?: () => boolean } = {},
): Promise<OverlayController | null> {
  if (activeController && activeTheme === themeId) {
    return activeController;
  }

  unmountSeasonalOverlay();

  const createRenderer = await loadThemeFactory(themeId);
  if (options.shouldAbort?.()) return null;

  activeTheme = themeId;
  activeController = createCanvasOverlayEngine(themeId, createRenderer, options);
  return activeController;
}
