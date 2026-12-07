import { Texture } from 'pixi.js';

/**
 * Plain-shape textures for PH1 (STD-D07), drawn once on a 2D canvas: the soft glow every spark
 * is drawn with, and the star tile behind the world. Colours and falloff follow the approved
 * mockups (UI-001 rev 4, UI-002 rev 2); the real look arrives with the style tests (PH3).
 */

/** Gold spark glow (UI-001). */
export const SPARK_GOLD = [255, 216, 154] as const;
/** Cool glow for what you hold (UI-002). */
export const HELD_COOL = [200, 235, 255] as const;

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

/** Size of one star tile, CSS px. The canvas is drawn at twice this and shown at half scale. */
export const STAR_TILE = 512;
const STAR_COUNT = 110;
const STAR_SEED = 778;

/** A tile of faint stars (UI-002's star field), the same every time. */
export function starTileTexture(): Texture {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = STAR_TILE * scale;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    // A tiny seeded generator: the same sky on every visit. Render-only, so not the sim's rng.
    let seed = STAR_SEED;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < STAR_COUNT; i++) {
      ctx.fillStyle = `rgba(220,225,255,${0.15 + rnd() * 0.45})`;
      const radius = rnd() * 1.1 + 0.2;
      ctx.beginPath();
      ctx.arc(rnd() * STAR_TILE, rnd() * STAR_TILE, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return Texture.from(canvas);
}
