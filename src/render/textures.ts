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

/** One tile of faint stars (the mockups' star field), the same every time. */
export function starTile(): readonly Star[] {
  // A tiny seeded generator: the same sky on every visit. Render-only, so not the sim's rng.
  let seed = STAR_SEED;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars: Star[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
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
