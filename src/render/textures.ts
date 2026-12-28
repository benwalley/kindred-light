import { Texture } from 'pixi.js';

/**
 * Plain-shape textures for PH1 (STD-D07), drawn once on a 2D canvas: the soft glow every spark
 * is drawn with, and the star tile behind the world. Colours and falloff follow the approved
 * mockups (UI-001 rev 4, UI-003 rev 2); the real look arrives with the style tests (PH3).
 */

/** Gold spark glow (UI-001). */
export const SPARK_GOLD = [255, 216, 154] as const;
/** The leader's warmer glow (UI-003). */
export const LEADER_GOLD = [255, 206, 120] as const;
/** The leader's bright core (UI-003). */
export const CORE_WHITE = [255, 255, 255] as const;
/** Amber glow of a spark going faster than the safe speed (UI-003, FLK-84). */
export const RUSH_AMBER = [255, 150, 80] as const;
/** The cool light of a turning spark (UI-001 rev 4, FLK-32). */
export const WAVE_COOL = [200, 235, 255] as const;
/** Selection glow in Send, the cool blue of the mockups (UI-003). */
export const SELECT_COOL = [191, 230, 255] as const;

const GLOW_SIZE = 64;

/** A round glow fading from `rgb` at the centre to clear at the edge. */
export function glowTexture(rgb: readonly [number, number, number]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = GLOW_SIZE / 2;
    const [r, g, b] = rgb;
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, `rgba(${r},${g},${b},1)`);
    gradient.addColorStop(0.1, `rgba(${r},${g},${b},0.85)`);
    gradient.addColorStop(0.3, `rgba(${r},${g},${b},0.22)`);
    gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  }
  return Texture.from(canvas);
}

/**
 * A white spark dot for the Sharp look (UI-009 rev 4, DEC-0075), tinted per spark: solid, with
 * its outer `edge` (share of its radius) fading to clear.
 */
export function sparkDotTexture(edge: number): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const e = Math.max(0.03, Math.min(0.9, edge));
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1 - e, 'rgba(255,255,255,1)');
    gradient.addColorStop(1 - e * 0.45, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

/** A smooth white glow with no bright centre, tinted per spark: the Sharp look's short glow (UI-009). */
export function softGlowTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = GLOW_SIZE / 2;
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  }
  return Texture.from(canvas);
}

/** Size of one star tile, CSS px: the same stars repeat every this many px. */
export const STAR_TILE = 512;
const STAR_COUNT = 110;
const STAR_SEED = 778;

export interface Star {
  /** Position in the tile, CSS px. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
}

/**
 * One tile of faint stars (the mockups' star field), the same every time: the stars behind the
 * world while the sky (PH3.2) is off.
 */
export function starTile(seed = STAR_SEED, count = STAR_COUNT): readonly Star[] {
  // A tiny seeded generator: the same sky on every visit. Render-only, so not the sim's rng.
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const alpha = 0.15 + rnd() * 0.45;
    const radius = rnd() * 1.1 + 0.2;
    stars.push({ x: rnd() * STAR_TILE, y: rnd() * STAR_TILE, radius, alpha });
  }
  return stars;
}

/** Star colour (the mockups'). */
export const STAR_TINT = 0xdce1ff;

/** A small solid dot with a soft edge, drawn at any size as a star. */
export function dotTexture(): Texture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.fill();
  }
  return Texture.from(canvas);
}

/** Planet hues (UI-003 rev 2): three cool ones, by the planet's look 0 to 2. */
export const PLANET_HUES = [
  [120, 110, 200],
  [90, 140, 190],
  [170, 110, 170],
] as const;
/**
 * The rings' planet hues (PH4.2, UI-016 Rings, DEC-0111), three to a ring by look 5 to 13: ring 1
 * warm rose and amber near home, ring 2 sea blue and teal, ring 3 (and beyond) violet and magenta,
 * the Aurora sky's gold, blue and magenta, one to a ring.
 */
export const RING_PLANET_HUES = [
  [225, 160, 120],
  [205, 140, 150],
  [220, 185, 130],
  [80, 170, 205],
  [95, 140, 215],
  [70, 185, 175],
  [165, 105, 215],
  [200, 100, 180],
  [130, 95, 225],
] as const;
/** Ring planets are lit this much more strongly than the test field's (UI-016's Lit). */
export const RING_PLANET_LIGHT = 1.4;
/** Rocks in rock fields (look 14, UI-016 rev 2): a dull warm grey. */
export const ROCK_HUE = [128, 118, 110] as const;
/** The warm start planet, where home goes in PH4.4 (UI-003's home). */
export const START_PLANET_HUE = [255, 190, 120] as const;
/** The hearth (PH2.4, UI-013 Glow): a planet lit warm from within. */
export const HEARTH_HUE = [255, 196, 120] as const;
/** The lit zone's warm light (PH2.4, UI-013 Wash). */
export const ZONE_WARM = [255, 214, 160] as const;
/** The faint halo showing how far a planet's pull reaches (WLD-43, UI-003). */
export const HALO_LILAC = [150, 140, 220] as const;
/** A halo reaches this many radii from the centre (UI-003). */
export const HALO_RADII = 2.6;

const PLANET_SIZE = 128;

/**
 * A planet's body (UI-003 rev 2): a dark disc lit faintly in its hue from the upper left. Drawn
 * at any size; its outline is stroked separately, so its width stays the same on screen.
 */
export function planetTexture(rgb: readonly [number, number, number], light = 1): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PLANET_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = PLANET_SIZE / 2;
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

/**
 * A planet's halo (WLD-43, UI-003): full from the centre to the surface (hidden by the planet),
 * then fading to clear at `HALO_RADII` radii. Drawn `HALO_RADII` times the planet's size.
 */
export function haloTexture(rgb: readonly [number, number, number]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PLANET_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = PLANET_SIZE / 2;
    const [r, g, b] = rgb;
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(1 / HALO_RADII, `rgba(${r},${g},${b},1)`);
    gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, PLANET_SIZE, PLANET_SIZE);
  }
  return Texture.from(canvas);
}

/**
 * A pool of light (PH2.4, UI-013 Wash), white to tint: flat in the middle, fading out over its
 * outer third. Drawn about 2.1 times the zone's radius across, so the zone's edge is in the fade.
 */
export function poolTexture(): Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(0.8, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}
