/**
 * Pure helpers for the render passes (rendering.md), kept apart from PixiJS so they can be
 * unit tested; the sky's own are in sky-place.ts.
 */

/** The sky's noise lattices repeat every this many cells (nebula.frag, PH3.2). */
export const NOISE_PERIOD = 289;

/** `v` wrapped into [0, `period`). Exact for any size of `v` a double can hold. */
export function wrapPeriod(v: number, period: number): number {
  const r = v % period;
  return r < 0 ? r + period : r;
}

export interface TargetSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The size of a pass's small texture, px: the screen (CSS px) over `divisor` (a whole number,
 * 1 to 16), rounded up and never under 1.
 */
export function targetSize(cssWidth: number, cssHeight: number, divisor: number): TargetSize {
  const d = Math.max(1, Math.min(16, Math.round(divisor) || 1));
  return {
    width: Math.max(1, Math.ceil(cssWidth / d)),
    height: Math.max(1, Math.ceil(cssHeight / d)),
  };
}

/**
 * Every how many sparks gets a light or a trail when `seen` were on screen last frame and at
 * most `max` may have one (DEC-0079): 1 while they fit, then enough to stay under `max`.
 */
export function strideFor(seen: number, max: number): number {
  if (!(max >= 1)) return Number.POSITIVE_INFINITY;
  return Math.max(1, Math.ceil(seen / Math.floor(max)));
}
