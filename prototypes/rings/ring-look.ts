/**
 * Mockup UI-016's planet colours. build.mjs points play-scene.ts's planet textures and outline
 * colours at the two arrays below, so the game's renderer draws ring planets in their ring's
 * colours, and the arrays are refilled in place when a switch or slider changes (the renderer
 * reads them every frame). Looks 0 to 2 are the game's hues, 3 the start planet, 4 the hearth,
 * 5 to 13 the rings', 14 the rocks of rock fields (ring-field.ts). Rev 2 keeps the owner's pick,
 * Rings; the other palettes stay for reference.
 */
import { Texture } from 'pixi.js';
import { HEARTH_HUE, PLANET_HUES, START_PLANET_HUE } from '../../src/render/textures';
import { HUES_PER_RING, RING_LOOK0, ROCK_LOOK } from './ring-field';

export type PaletteId = 'same' | 'rings' | 'deepen';
type Rgb = readonly [number, number, number];

/** Each palette's three hues for rings 1, 2 and 3. */
export const PALETTES: Record<PaletteId, readonly [readonly Rgb[], readonly Rgb[], readonly Rgb[]]> = {
  // The game's three cool hues in every ring (UI-003).
  same: [PLANET_HUES, PLANET_HUES, PLANET_HUES],
  // Ring 1 warm (rose and amber, near home), ring 2 sea blue and teal, ring 3 violet and magenta:
  // the Aurora sky's gold, blue and magenta, one to a ring.
  rings: [
    [
      [225, 160, 120],
      [205, 140, 150],
      [220, 185, 130],
    ],
    [
      [80, 170, 205],
      [95, 140, 215],
      [70, 185, 175],
    ],
    [
      [165, 105, 215],
      [200, 100, 180],
      [130, 95, 225],
    ],
  ],
  // The game's lilac family, paler and lighter near home, deeper and darker farther out.
  deepen: [
    [
      [175, 170, 230],
      [150, 185, 225],
      [205, 165, 215],
    ],
    [
      [120, 110, 200],
      [90, 140, 190],
      [170, 110, 170],
    ],
    [
      [80, 60, 170],
      [60, 85, 160],
      [115, 60, 150],
    ],
  ],
};

export const LOOK = {
  palette: 'rings' as PaletteId,
  /** How strongly planets are lit, × the game's (1 is UI-003's). */
  light: 1.4,
  /** Colour strength, × (0 grey, 1 as the palette). */
  colour: 1,
  /** Hue turn per ring, degrees. */
  turn: [0, 0, 0] as [number, number, number],
  /** Rocks in rock fields: a dull warm grey, lit as the game's planets. */
  rock: [128, 118, 110] as Rgb,
};

const LOOKS = ROCK_LOOK + 1;
export const planetTextures: Texture[] = [];
export const planetColors: number[] = [];

/** The colour a ring planet is drawn in, after the sliders. */
export function ringHue(ring: number, hue: number): Rgb {
  const base = PALETTES[LOOK.palette][ring]?.[hue] ?? [128, 128, 128];
  return adjust(base, LOOK.turn[ring] ?? 0, LOOK.colour);
}

/** Refills the textures and outline colours from LOOK. */
export function refreshLooks(): void {
  const hues: Rgb[] = [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE];
  for (let ring = 0; ring < 3; ring++) {
    for (let h = 0; h < HUES_PER_RING; h++) hues.push(ringHue(ring, h));
  }
  hues.push(LOOK.rock);
  for (let i = 0; i < LOOKS; i++) {
    const rgb = hues[i] ?? [128, 128, 128];
    const ringLook = i >= RING_LOOK0 && i < ROCK_LOOK;
    // Old textures are left to the garbage collector: the renderer may still hold one this frame.
    planetTextures[i] = planetTexture(rgb, ringLook ? LOOK.light : 1);
    planetColors[i] = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
  }
}

/** The game's planet body (textures.ts), with how strongly it is lit as a parameter. */
function planetTexture(rgb: Rgb, light: number): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const r = c - 1;
    const [red, green, blue] = rgb;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fillStyle = '#05060f';
    ctx.fill();
    const lit = ctx.createRadialGradient(c - r * 0.4, c - r * 0.45, r * 0.1, c, c, r);
    lit.addColorStop(0, `rgba(${red},${green},${blue},${Math.min(1, 0.3 * light)})`);
    lit.addColorStop(0.55, `rgba(${red},${green},${blue},${Math.min(1, 0.1 * light)})`);
    lit.addColorStop(1, 'rgba(4,5,12,1)');
    ctx.fillStyle = lit;
    ctx.fill();
  }
  return Texture.from(canvas);
}

/** Turns a colour's hue by `deg` and scales its saturation by `sat`. */
function adjust([r, g, b]: Rgb, deg: number, sat: number): Rgb {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const rr = r / 255;
    const gg = g / 255;
    const bb = b / 255;
    h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
    h /= 6;
  }
  h = (((h + deg / 360) % 1) + 1) % 1;
  s = Math.min(1, s * sat);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number): number => {
    const u = ((t % 1) + 1) % 1;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}
