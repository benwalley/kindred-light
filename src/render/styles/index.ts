/**
 * Style palettes (REN-07): pure data, so the PH3.2 style test (Nebula, Ember, Aurora, Abyss)
 * and later palettes (EP-009, accessibility) are just new entries here. Colours are 0 to 255.
 *
 * PH3.1 has one style, `PLAIN`: the colours the game already uses (the mockups'), with a dim
 * indigo nebula, so each new pass can be tried and measured before the style round.
 */
export type Rgb = readonly [number, number, number];

export interface Style {
  readonly name: string;
  /** Empty space under the nebula (VIS-04); the renderer's background is the scene's own. */
  readonly space: Rgb;
  /** The nebula's three cloud colours (VIS-04). */
  readonly nebula: readonly [Rgb, Rgb, Rgb];
  /** The far and near star layers (VIS-04). */
  readonly stars: Rgb;
  /** Unlit areas under the light map, times `fx.ambient` (VIS-03). */
  readonly ambient: Rgb;
  /** The light that sparks, hearths and the lit zone throw on the light map (VIS-03). */
  readonly light: Rgb;
  /** Spark trails (VIS-07). */
  readonly trail: Rgb;
  /** Bloom's halo (VIS-02). */
  readonly bloom: Rgb;
}

export const PLAIN: Style = {
  name: 'Plain',
  space: [5, 6, 15],
  nebula: [
    [46, 40, 110],
    [24, 74, 96],
    [96, 42, 86],
  ],
  stars: [220, 225, 255],
  ambient: [205, 210, 255],
  light: [255, 238, 214],
  trail: [255, 216, 154],
  bloom: [255, 228, 186],
};

export const STYLES: readonly Style[] = [PLAIN];

/** `rgb` as a PixiJS colour number. */
export function hexOf([r, g, b]: Rgb): number {
  return (r << 16) | (g << 8) | b;
}

/** `rgb` as 0 to 1 floats, written into `out` (for a shader uniform). */
export function unitOf([r, g, b]: Rgb, out: Float32Array): Float32Array {
  out[0] = r / 255;
  out[1] = g / 255;
  out[2] = b / 255;
  return out;
}
