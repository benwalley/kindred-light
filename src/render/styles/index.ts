/**
 * Style palettes (REN-07): pure data, so palettes for areas or dangers (UI-015's owner note), the
 * later variants (EP-009) and accessibility palettes are just new entries here. Colours are 0
 * to 255.
 *
 * PH3.2 (UI-015 rev 7, DEC-0102): the space behind the flock takes its colours from the style:
 * Aurora (the default: magenta and teal over blue-black, gold nearest the stars), Violet and
 * Plain, switched by `fx.style`. The light, trail and bloom colours are still the game's own in
 * all three until those passes have their style round.
 */
export type Rgb = readonly [number, number, number];

export interface Style {
  readonly name: string;
  /** Empty space under the nebulae (VIS-04). */
  readonly space: Rgb;
  /** The nebulae's gas (VIS-04): far from their stars, near them, and between. */
  readonly nebula: readonly [Rgb, Rgb, Rgb];
  /** The hot stars' own light at a nebula's heart. */
  readonly core: Rgb;
  /** The glow nearest the stars and in the star clouds (gold in the owner's references). */
  readonly warm: Rgb;
  /** The deep blue of shaded gas and of space. */
  readonly cool: Rgb;
  /** The scene's own star tile, when the sky is off (VIS-04). */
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

/** The light, trail and bloom colours the game already uses (PH3.1). */
const GAME_LIGHT = {
  stars: [220, 225, 255],
  ambient: [205, 210, 255],
  light: [255, 238, 214],
  trail: [255, 216, 154],
  bloom: [255, 228, 186],
} as const;

/** Strong magenta and teal over blue-black, an orange-pink core, gold nearest the stars (UI-015). */
export const AURORA: Style = {
  name: 'Aurora',
  space: [4, 6, 16],
  nebula: [
    [210, 60, 182],
    [36, 160, 200],
    [70, 96, 240],
  ],
  core: [255, 196, 150],
  warm: [255, 150, 70],
  cool: [30, 55, 140],
  ...GAME_LIGHT,
};

/** A deep violet night: blue round it, rose where the gas is thick, a warm white core (UI-015). */
export const VIOLET: Style = {
  name: 'Violet',
  space: [6, 5, 20],
  nebula: [
    [104, 58, 196],
    [52, 92, 214],
    [222, 104, 190],
  ],
  core: [255, 222, 196],
  warm: [255, 178, 118],
  cool: [40, 40, 128],
  ...GAME_LIGHT,
};

/** The game's colours before the style round: indigo, teal and rose, quiet and dark (PH3.1). */
export const PLAIN: Style = {
  name: 'Plain',
  space: [5, 6, 15],
  nebula: [
    [46, 40, 110],
    [24, 74, 96],
    [96, 42, 86],
  ],
  core: [255, 226, 205],
  warm: [255, 196, 150],
  cool: [24, 46, 92],
  ...GAME_LIGHT,
};

/** By `fx.style`: 0 Aurora (the default), 1 Violet, 2 Plain. */
export const STYLES: readonly Style[] = [AURORA, VIOLET, PLAIN];

/** The style `fx.style` picks, rounded and kept in range. */
export function styleAt(index: number): Style {
  const i = Math.max(0, Math.min(STYLES.length - 1, Math.round(index) || 0));
  return STYLES[i] ?? AURORA;
}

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
