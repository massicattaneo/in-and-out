interface OutgoingHeadingSnapshot {
  element: HTMLElement;
  rect: DOMRect;
  capturedAt: number;
}

interface OutgoingImageSnapshot {
  element: HTMLImageElement;
  rect: DOMRect;
  srcKey: string;
  capturedAt: number;
}

interface TransitionControllerState {
  headingSnapshot: OutgoingHeadingSnapshot | null;
  imageSnapshot: OutgoingImageSnapshot | null;
  activeGhost: HTMLElement | null;
  activeObserver: MutationObserver | null;
  observerTimer: number | undefined;
}

const MAX_SNAPSHOT_AGE_MS = 1200;
const MAX_OBSERVER_WAIT_MS = 450;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

function isRectInViewport(rect: DOMRect): boolean {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

function normalizeImageSrc(src: string): string {
  if (!src) return "";
  try {
    return new URL(src, window.location.origin).pathname;
  } catch {
    return src;
  }
}

function spawnGhostHeading(heading: HTMLElement, rect: DOMRect): HTMLElement {
  const computed = window.getComputedStyle(heading);
  const ghost = heading.cloneNode(true) as HTMLElement;

  ghost.setAttribute("aria-hidden", "true");
  ghost.style.position = "fixed";
  ghost.style.top = `${rect.top}px`;
  ghost.style.left = `${rect.left}px`;
  ghost.style.width = `${rect.width}px`;
  ghost.style.margin = "0";
  ghost.style.padding = "0";
  ghost.style.pointerEvents = "none";
  ghost.style.zIndex = "35";
  ghost.style.font = computed.font;
  ghost.style.letterSpacing = computed.letterSpacing;
  ghost.style.textTransform = computed.textTransform;
  ghost.style.lineHeight = computed.lineHeight;
  ghost.style.color = computed.color;
  ghost.style.textAlign = computed.textAlign;
  ghost.style.willChange = "transform, opacity";

  document.body.appendChild(ghost);

  const anim = ghost.animate(
    [
      { opacity: 1, transform: "translate3d(0, 0, 0)" },
      { opacity: 0, transform: "translate3d(0, -10px, 0)" },
    ],
    {
      duration: 170,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    },
  );

  const removeGhost = () => {
    if (ghost.isConnected) ghost.remove();
  };
  anim.onfinish = removeGhost;
  anim.oncancel = removeGhost;

  return ghost;
}

function animateIncomingHeroCompanion(heading: HTMLElement): void {
  const parent = heading.parentElement;
  if (!parent) return;

  const companions: HTMLElement[] = [];

  const next = heading.nextElementSibling;
  if (next instanceof HTMLParagraphElement) {
    companions.push(next);
  }

  const breadcrumb =
    heading.previousElementSibling instanceof HTMLElement &&
    heading.previousElementSibling.tagName === "NAV"
      ? heading.previousElementSibling
      : parent.parentElement?.querySelector(":scope > nav");
  if (breadcrumb instanceof HTMLElement) {
    companions.push(breadcrumb);
  }

  for (const el of companions) {
    if (typeof el.animate !== "function") continue;
    if (!isRectInViewport(el.getBoundingClientRect())) continue;
    el.animate(
      [
        { opacity: 0, transform: "translate3d(0, 8px, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: 260,
        delay: 40,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      },
    );
  }
}

function animateIncomingHeading(heading: HTMLElement, oldRect: DOMRect): void {
  if (typeof heading.animate !== "function") return;
  const newRect = heading.getBoundingClientRect();
  if (!isRectInViewport(newRect)) return;

  const rawDx = oldRect.left - newRect.left;
  const rawDy = oldRect.top - newRect.top;

  const nearlySameSpot = Math.abs(rawDx) < 4 && Math.abs(rawDy) < 4;
  const dx = nearlySameSpot ? 0 : clamp(rawDx, -48, 48);
  const dy = nearlySameSpot ? 12 : clamp(rawDy, -32, 32);

  heading.animate(
    [
      { opacity: 0, transform: `translate3d(${dx}px, ${dy}px, 0)` },
      { opacity: 1, transform: "translate3d(0, 0, 0)" },
    ],
    {
      duration: 280,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  );

  animateIncomingHeroCompanion(heading);
}

function animateIncomingImageFlip(targetImg: HTMLImageElement, oldRect: DOMRect): void {
  if (typeof targetImg.animate !== "function") return;
  const newRect = targetImg.getBoundingClientRect();
  if (!isRectInViewport(newRect) || newRect.width < 40 || newRect.height < 40) return;

  const dx = oldRect.left - newRect.left;
  const dy = oldRect.top - newRect.top;
  const scaleX = oldRect.width / newRect.width;
  const scaleY = oldRect.height / newRect.height;

  if (
    Math.abs(dx) < 8 &&
    Math.abs(dy) < 8 &&
    Math.abs(scaleX - 1) < 0.05 &&
    Math.abs(scaleY - 1) < 0.05
  ) {
    return;
  }

  const prevOrigin = targetImg.style.transformOrigin;
  targetImg.style.transformOrigin = "top left";

  const anim = targetImg.animate(
    [
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY})` },
      { transform: "translate3d(0, 0, 0) scale(1, 1)" },
    ],
    {
      duration: 320,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  );

  const restore = () => {
    targetImg.style.transformOrigin = prevOrigin;
  };
  anim.onfinish = restore;
  anim.oncancel = restore;
}

function findMatchingIncomingImage(
  mainEl: HTMLElement,
  imgSnapshot: OutgoingImageSnapshot,
): HTMLImageElement | null {
  const candidates = Array.from(mainEl.querySelectorAll("img")).filter(
    (img): img is HTMLImageElement =>
      img instanceof HTMLImageElement && img !== imgSnapshot.element,
  );
  if (candidates.length === 0 || !imgSnapshot.srcKey) return null;

  return (
    candidates.find((img) => {
      const candidateKey = normalizeImageSrc(img.currentSrc || img.src);
      return candidateKey === imgSnapshot.srcKey && isRectInViewport(img.getBoundingClientRect());
    }) ?? null
  );
}

function clearGhost(state: TransitionControllerState): void {
  if (state.activeGhost?.isConnected) {
    state.activeGhost.remove();
  }
  state.activeGhost = null;
}

function clearObserver(state: TransitionControllerState): void {
  if (state.activeObserver) {
    state.activeObserver.disconnect();
    state.activeObserver = null;
  }
  if (state.observerTimer !== undefined) {
    window.clearTimeout(state.observerTimer);
    state.observerTimer = undefined;
  }
}

function isPlainPrimaryClick(event: MouseEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function isNavigableInternalAnchor(anchor: HTMLAnchorElement): boolean {
  try {
    const url = new URL(anchor.href, window.location.origin);
    return url.origin === window.location.origin && url.pathname !== window.location.pathname;
  } catch {
    return false;
  }
}

function findCardImageElement(anchor: HTMLAnchorElement): HTMLImageElement | null {
  const directImg = anchor.querySelector("img");
  if (directImg instanceof HTMLImageElement) return directImg;
  const articleImg = anchor.closest("article")?.querySelector("img");
  return articleImg instanceof HTMLImageElement ? articleImg : null;
}

function buildImageSnapshot(cardImg: HTMLImageElement): OutgoingImageSnapshot | null {
  const rect = cardImg.getBoundingClientRect();
  if (!isRectInViewport(rect) || rect.width < 60 || rect.height < 60) return null;
  const srcKey = normalizeImageSrc(cardImg.currentSrc || cardImg.src);
  if (!srcKey) return null;
  return { element: cardImg, rect, srcKey, capturedAt: performance.now() };
}

function captureClickedCardImageSnapshot(event: MouseEvent): OutgoingImageSnapshot | null {
  if (prefersReducedMotion() || !isPlainPrimaryClick(event)) return null;
  if (!(event.target instanceof Element)) return null;
  const anchor = event.target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement) || !isNavigableInternalAnchor(anchor)) return null;
  const cardImg = findCardImageElement(anchor);
  return cardImg ? buildImageSnapshot(cardImg) : null;
}

function captureOutgoingHeading(
  state: TransitionControllerState,
  mainEl: HTMLElement | undefined,
): void {
  if (!mainEl || prefersReducedMotion()) return;
  const heading = mainEl.querySelector("h1");
  if (!(heading instanceof HTMLElement) || typeof heading.animate !== "function") return;
  const rect = heading.getBoundingClientRect();
  if (!isRectInViewport(rect)) return;

  clearObserver(state);
  clearGhost(state);
  state.headingSnapshot = { element: heading, rect, capturedAt: performance.now() };
  state.activeGhost = spawnGhostHeading(heading, rect);
}

function getFreshSnapshot<T extends { capturedAt: number }>(
  snapshot: T | null,
  now: number,
): T | null {
  return snapshot && now - snapshot.capturedAt <= MAX_SNAPSHOT_AGE_MS ? snapshot : null;
}

function animatePendingHeading(
  mainEl: HTMLElement,
  pendingHeading: OutgoingHeadingSnapshot,
  state: TransitionControllerState,
): boolean {
  const heading = mainEl.querySelector("h1");
  if (!(heading instanceof HTMLElement) || heading === pendingHeading.element) return false;
  state.headingSnapshot = null;
  animateIncomingHeading(heading, pendingHeading.rect);
  return true;
}

function animatePendingImage(
  mainEl: HTMLElement,
  pendingImage: OutgoingImageSnapshot,
  state: TransitionControllerState,
): boolean {
  const matchingImg = findMatchingIncomingImage(mainEl, pendingImage);
  if (!matchingImg) return false;
  state.imageSnapshot = null;
  animateIncomingImageFlip(matchingImg, pendingImage.rect);
  return true;
}

function playIncomingTransition(
  state: TransitionControllerState,
  mainEl: HTMLElement | undefined,
): void {
  if (!mainEl || prefersReducedMotion()) {
    state.headingSnapshot = null;
    state.imageSnapshot = null;
    return;
  }

  const now = performance.now();
  const pendingHeading = getFreshSnapshot(state.headingSnapshot, now);
  const pendingImage = getFreshSnapshot(state.imageSnapshot, now);
  if (!pendingHeading && !pendingImage) {
    state.headingSnapshot = null;
    state.imageSnapshot = null;
    return;
  }

  clearObserver(state);
  let headingDone = !pendingHeading;
  let imageDone = !pendingImage;

  const tryAnimate = (): boolean => {
    if (!headingDone && pendingHeading) {
      headingDone = animatePendingHeading(mainEl, pendingHeading, state);
    }
    if (!imageDone && pendingImage) {
      imageDone = animatePendingImage(mainEl, pendingImage, state);
    }
    if (headingDone && imageDone) {
      clearObserver(state);
      return true;
    }
    return false;
  };

  requestAnimationFrame(() => {
    if (tryAnimate()) return;
    state.activeObserver = new MutationObserver(() => {
      tryAnimate();
    });
    state.activeObserver.observe(mainEl, { childList: true, subtree: true });
    state.observerTimer = window.setTimeout(() => {
      state.headingSnapshot = null;
      state.imageSnapshot = null;
      clearObserver(state);
    }, MAX_OBSERVER_WAIT_MS);
  });
}

/**
 * Coordinates instant, non-blocking FLIP + ghost transitions between page `<h1>` titles,
 * hero companions (subtitle/breadcrumb), and clicked card images -> detail hero images
 * without delaying Solid Router.
 */
export function createRouteTitleTransitionController() {
  const state: TransitionControllerState = {
    headingSnapshot: null,
    imageSnapshot: null,
    activeGhost: null,
    activeObserver: null,
    observerTimer: undefined,
  };

  return {
    captureClickedCardImage: (event: MouseEvent) => {
      const snapshot = captureClickedCardImageSnapshot(event);
      if (snapshot) state.imageSnapshot = snapshot;
    },
    captureOutgoing: (mainEl: HTMLElement | undefined) => captureOutgoingHeading(state, mainEl),
    playIncoming: (mainEl: HTMLElement | undefined) => playIncomingTransition(state, mainEl),
    dispose: () => {
      state.headingSnapshot = null;
      state.imageSnapshot = null;
      clearObserver(state);
      clearGhost(state);
    },
  };
}
