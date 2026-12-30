import { describe, expect, it } from "vitest";
import {
  buildOverlayBackdropStyle,
  resolvePortalOriginFromRect,
} from "./createOverlayPortalMotion";

describe("resolvePortalOriginFromRect", () => {
  const viewport = { width: 1280, height: 800 };

  it("returns the trigger center when the button is visible in the viewport", () => {
    expect(
      resolvePortalOriginFromRect(
        { left: 848, top: 18, right: 944, bottom: 54, width: 96, height: 36 },
        viewport,
      ),
    ).toEqual({ x: "896px", y: "36px" });
  });

  it("returns null when the trigger is off-screen above the viewport", () => {
    expect(
      resolvePortalOriginFromRect(
        { left: 848, top: -1482, right: 944, bottom: -1446, width: 96, height: 36 },
        viewport,
      ),
    ).toBeNull();
  });

  it("returns null when the trigger is outside the bottom, left, or right edges", () => {
    expect(
      resolvePortalOriginFromRect(
        { left: 100, top: 820, right: 196, bottom: 856, width: 96, height: 36 },
        viewport,
      ),
    ).toBeNull();
    expect(
      resolvePortalOriginFromRect(
        { left: -120, top: 20, right: -24, bottom: 56, width: 96, height: 36 },
        viewport,
      ),
    ).toBeNull();
    expect(
      resolvePortalOriginFromRect(
        { left: 1300, top: 20, right: 1396, bottom: 56, width: 96, height: 36 },
        viewport,
      ),
    ).toBeNull();
  });

  it("returns null for collapsed rects or invalid viewport dimensions", () => {
    expect(
      resolvePortalOriginFromRect(
        { left: 100, top: 20, right: 100, bottom: 56, width: 0, height: 36 },
        viewport,
      ),
    ).toBeNull();
    expect(
      resolvePortalOriginFromRect(
        { left: 100, top: 20, right: 196, bottom: 56, width: 96, height: 36 },
        { width: 0, height: 800 },
      ),
    ).toBeNull();
  });

  it("clamps partially visible trigger centers into the viewport bounds", () => {
    expect(
      resolvePortalOriginFromRect(
        { left: 1260, top: -20, right: 1320, bottom: 10, width: 60, height: 30 },
        viewport,
      ),
    ).toEqual({ x: "1280px", y: "0px" });
  });
});

describe("buildOverlayBackdropStyle", () => {
  it("uses 150vmax when entered and 0vmax when collapsed so the clip circle covers any aspect ratio", () => {
    const entered = buildOverlayBackdropStyle({
      entered: true,
      reducedMotion: false,
      origin: { x: "896px", y: "36px" },
    });
    expect(entered["clip-path"]).toBe("circle(150vmax at 896px 36px)");
    expect(entered.opacity).toBe("1");

    const closed = buildOverlayBackdropStyle({
      entered: false,
      reducedMotion: false,
      origin: { x: "896px", y: "36px" },
    });
    expect(closed["clip-path"]).toBe("circle(0vmax at 896px 36px)");
    expect(closed.opacity).toBe("0");
  });

  it("omits clip-path when reduced motion is preferred", () => {
    const style = buildOverlayBackdropStyle({
      entered: true,
      reducedMotion: true,
      origin: { x: "896px", y: "36px" },
    });
    expect(style["clip-path"]).toBeUndefined();
    expect(style.opacity).toBe("1");
  });
});
