/**
 * Pure helpers for the PH3.1 passes (rendering.md), kept apart from PixiJS so they can be
 * unit tested.
 */

/** The nebula's noise lattice repeats every this many cells (nebula.frag). */
export const NOISE_PERIOD = 289;

/** `v` wrapped into [0, `period`). Exact for any size of `v` a double can hold. */
export function wrapPeriod(v: number, period: number): number {
  const r = v % period;
  return r < 0 ? r + period : r;
}

/**
 * Where the camera is in the nebula's noise cells, wrapped (VIS-04, DEC-0079): world px times
 * the nebula's parallax, over the cell size in screen px. Wrapping at the lattice's period
 * leaves the picture unchanged, so far-off places never reach the GPU as large numbers.
 */
export function noiseOffset(world: number, parallax: number, cellPx: number): number {
  return wrapPeriod((world * parallax) / Math.max(1, cellPx), NOISE_PERIOD);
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
