/**
 * Pure sizing rules for the game canvas (PH0.2). Kept free of DOM and PixiJS so they can be
 * unit-tested in Node.
 */

/**
 * Highest device pixel ratio the canvas renders at (REN-02). Phones report 3 or more, but
 * rendering at 3× costs over twice the pixels of 2× for little visible gain on tiny glowing
 * sparks. This is a rendering limit, not a gameplay number, so it lives here, not in tuning.
 */
export const MAX_DEVICE_PIXEL_RATIO = 2;

export interface DisplaySize {
  /** Canvas width in CSS pixels; the world is laid out in these units. */
  readonly cssWidth: number;
  /** Canvas height in CSS pixels. */
  readonly cssHeight: number;
  /** Device pixels per CSS pixel the renderer draws at, after the cap. */
  readonly resolution: number;
  /** Width of the canvas backing store in device pixels. */
  readonly pixelWidth: number;
  /** Height of the canvas backing store in device pixels. */
  readonly pixelHeight: number;
}

/**
 * Works out the canvas size for a window of the given CSS size and device pixel ratio.
 * Sizes are floored to whole CSS pixels and never drop below 1, so a hidden or collapsed
 * window can't produce a zero-sized canvas. A missing or invalid ratio counts as 1.
 */
export function computeDisplaySize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxRatio: number = MAX_DEVICE_PIXEL_RATIO,
): DisplaySize {
  const width = wholeAtLeastOne(cssWidth);
  const height = wholeAtLeastOne(cssHeight);
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const resolution = Math.min(ratio, maxRatio);
  return {
    cssWidth: width,
    cssHeight: height,
    resolution,
    pixelWidth: Math.round(width * resolution),
    pixelHeight: Math.round(height * resolution),
  };
}

/** True when two sizes would need the renderer to be resized. */
export function displaySizeChanged(a: DisplaySize, b: DisplaySize): boolean {
  return a.cssWidth !== b.cssWidth || a.cssHeight !== b.cssHeight || a.resolution !== b.resolution;
}

function wholeAtLeastOne(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
}
