export interface ViewportState {
  width: number;
  height: number;
  isCompact: boolean;
  /** 1 on full-viewport hero, scaled down (0.35..1) inside shorter banner hosts. */
  densityScale: number;
}

export interface PointerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}

export interface FrameContext {
  ctx: CanvasRenderingContext2D;
  dt: number;
  elapsed: number;
  viewport: ViewportState;
  pointer: PointerState;
  scrollDeltaY: number;
}

export interface SeasonalThemeRenderer {
  resize(viewport: ViewportState): void;
  update(frame: FrameContext): void;
  draw(frame: FrameContext): void;
  destroy?(): void;
}
