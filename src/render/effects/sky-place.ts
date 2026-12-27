/**
 * The space behind the flock (PH3.2, VIS-04, mockup UI-015 rev 7, DEC-0102): its pure parts, kept
 * apart from PixiJS so they can be unit tested. Where the nebulae are, where each texture and
 * noise layer starts at a place, when the nebula cache must be drawn again, and the star fields.
 *
 * The sky is measured in sky units: `fx.skyScale` world px each. It sits far back, so it moves
 * and zooms less than the world (`depthScale`). Everything here is found by place, a few cells at
 * a time, and worked out in doubles; the shaders only ever see small numbers relative to the
 * screen or the cache, so a place a hundred million px out is drawn as exactly as home and no
 * frame's work grows with the world (DEC-0079).
 */
import { NOISE_PERIOD, wrapPeriod } from './fx-math';

/** Screen px per world px for something `back` deep behind the world at `zoom` (1: zoom itself at 0). */
export function depthScale(zoom: number, back: number): number {
  return zoom / (1 + zoom * Math.max(0, back));
}

/** A hash of three whole numbers to [0, 1). */
export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Where the sky is at a camera: the camera's place in sky units and screen px per unit. */
export interface SkyView {
  x: number;
  y: number;
  ppu: number;
}

/** The sky at world `camX`, `camY` and `zoom`, `scale` world px a unit and `back` deep. */
export function skyViewAt(
  camX: number,
  camY: number,
  zoom: number,
  scale: number,
  back: number,
  out: SkyView,
): SkyView {
  const s = Math.max(100, scale);
  out.x = camX / s;
  out.y = camY / s;
  out.ppu = s * depthScale(zoom, back);
  return out;
}

/* ---- the nebulae ---- */

/**
 * A nebula: its middle (sky units), radius, how deep its heart sits (0 front to 1 back), its
 * heart's power, colour turn, hollow size and how full of gas it is. Small ones (bubbles and
 * knots) have finer clouds, `octaves` finer than the great ones, and a bubble's gas is a shell.
 * `i`, `j` is its cell, for hashing its stars.
 */
export interface Nebula {
  x: number;
  y: number;
  r: number;
  zc: number;
  power: number;
  turn: number;
  hollow: number;
  gas: number;
  seed: number;
  small: boolean;
  octaves: number;
  shell: number;
  i: number;
  j: number;
}

/** At most one great nebula in each cell of this many units, placed at random in it. */
export const BIG_CELL = 6;
/** The small ones' finer grid. */
export const SMALL_CELL = 2.2;
/** Their largest radii, units. */
export const BIG_R_MAX = BIG_CELL * 0.54;
export const SMALL_R_MAX = 0.62;
/** A nebula's glow reaches at most this many radii out (nebula.frag: 1 / 0.6, and a little more). */
export const NEBULA_REACH = 1.7;
/** At most this many nebulae in one strip of the cache (nebula.frag's arrays). */
export const MAX_NEBULAE = 32;
/** No small one within this many of a great one's radii. */
const SMALL_CLEAR = 1.3;
/** The gas noise gets this much finer each octave (nebula.frag: LACUNARITY). */
export const GAS_LACUNARITY = 2.03;

/** The great nebula in cell `i`, `j`, if it has one; `cover` (fx.skyCover) sets how many do. */
export function bigNebulaAt(i: number, j: number, cover: number): Nebula | undefined {
  const h = (k: number): number => hash3(i, j, 900 + k);
  if (h(0) > Math.min(1, cover * 8)) return undefined;
  return {
    x: (i + 0.15 + 0.7 * h(1)) * BIG_CELL,
    y: (j + 0.15 + 0.7 * h(2)) * BIG_CELL,
    r: BIG_CELL * (0.32 + 0.22 * h(3)),
    zc: 0.4 + 0.2 * h(4),
    power: 0.6 + 0.7 * h(5),
    turn: (h(6) - 0.5) * 0.9,
    hollow: 0.26 + 0.14 * h(7),
    gas: 0.85 + 0.3 * h(8),
    seed: h(9),
    small: false,
    octaves: 0,
    shell: 0,
    i,
    j,
  };
}

/**
 * The small nebula in cell `i`, `j` of the finer grid, if it has one: a bubble (a shell of gas
 * round one star) or a compact glowing knot, never inside a great one.
 */
export function smallNebulaAt(i: number, j: number, cover: number): Nebula | undefined {
  const h = (k: number): number => hash3(i, j, 1700 + k);
  if (h(0) > Math.min(1, cover * 5)) return undefined;
  const x = (i + 0.15 + 0.7 * h(1)) * SMALL_CELL;
  const y = (j + 0.15 + 0.7 * h(2)) * SMALL_CELL;
  const bi = Math.floor(x / BIG_CELL);
  const bj = Math.floor(y / BIG_CELL);
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const big = bigNebulaAt(bi + di, bj + dj, cover);
      if (big && Math.hypot(big.x - x, big.y - y) < big.r * SMALL_CLEAR) return undefined;
    }
  }
  const bubble = h(3) < 0.4;
  const r = 0.28 + 0.34 * h(4);
  // Their clouds are this many times finer than a great one's (UI-015 rev 7).
  const scale = (bubble ? 3.6 : 2.6) / Math.sqrt(r * 3);
  return {
    x,
    y,
    r,
    zc: 0.5,
    power: (bubble ? 0.35 : 0.45) + 0.5 * h(5),
    turn: (h(6) - 0.5) * 1.2,
    hollow: bubble ? 0.55 + 0.15 * h(7) : 0.18 + 0.1 * h(7),
    gas: bubble ? 0.7 : 1,
    seed: h(9),
    small: true,
    octaves: Math.log(scale) / Math.log(GAS_LACUNARITY),
    shell: bubble ? 0.9 : 0,
    i,
    j,
  };
}

/**
 * The nebulae whose glow reaches into the rectangle `x0`, `y0` to `x1`, `y1` (sky units), great
 * ones first, at most `max`. Only the cells round the rectangle are looked at.
 */
export function nebulaeIn(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cover: number,
  out: Nebula[],
  max = MAX_NEBULAE,
): Nebula[] {
  out.length = 0;
  const grids = [
    { cell: BIG_CELL, reach: BIG_R_MAX * NEBULA_REACH, at: bigNebulaAt },
    { cell: SMALL_CELL, reach: SMALL_R_MAX * NEBULA_REACH, at: smallNebulaAt },
  ];
  for (const { cell, reach, at } of grids) {
    for (let j = Math.floor((y0 - reach) / cell); j <= Math.floor((y1 + reach) / cell); j++) {
      for (let i = Math.floor((x0 - reach) / cell); i <= Math.floor((x1 + reach) / cell); i++) {
        const n = at(i, j, cover);
        if (!n) continue;
        const dx = Math.max(x0 - n.x, 0, n.x - x1);
        const dy = Math.max(y0 - n.y, 0, n.y - y1);
        if (Math.hypot(dx, dy) < n.r * NEBULA_REACH && out.length < max) out.push(n);
      }
    }
  }
  return out;
}

/* ---- where the noise starts ---- */

/** The 2D layers of nebula.frag: cells per unit of each (its uniform's name in the comment). */
export const SKY_LAYERS = {
  lobes: 0.32, // uLobes: the nebulae's ragged outlines
  warp0: 0.3, // uWarp0, uWarp1: the faint texture's folds
  warp1: 0.6,
  fil: 2.4, // uFil: its fine filaments
  cirrus: 0.5, // uCirrus: its wisps
} as const;

/** The gas noise's first octave, cells per unit (nebula.frag: F). */
export const GAS_FREQ = 1.7;
/** Octaves of gas noise nebula.frag may use (uG). */
export const GAS_OCTAVES = 9;

/**
 * Where a 2D layer of `cells` per unit starts at sky place `c`, wrapped where its lattice repeats
 * (nebula.frag adds the small offset from the cache's middle).
 */
export function layerStart(c: number, cells: number): number {
  return wrapPeriod(c * cells, NOISE_PERIOD);
}

/**
 * Where each octave of the gas noise starts at sky place `cx`, `cy`, wrapped, into `out` (three
 * numbers an octave): nebula.frag turns the first octave by R3 and each next one by R3 times
 * GAS_LACUNARITY plus an offset, and does the same here in doubles, so each octave's start is
 * exact however far out the place is.
 */
export function gasStarts(cx: number, cy: number, out: Float32Array): Float32Array {
  // R3 as nebula.frag declares it (GLSL lists it by columns).
  let x = cx * GAS_FREQ;
  let y = cy * GAS_FREQ;
  let z = 0;
  [x, y, z] = turnR3(x, y, z);
  for (let k = 0; k < GAS_OCTAVES; k++) {
    out[k * 3] = wrapPeriod(x, NOISE_PERIOD);
    out[k * 3 + 1] = wrapPeriod(y, NOISE_PERIOD);
    out[k * 3 + 2] = wrapPeriod(z, NOISE_PERIOD);
    [x, y, z] = turnR3(x, y, z);
    x = x * GAS_LACUNARITY + 1.7;
    y = y * GAS_LACUNARITY + 9.2;
    z = z * GAS_LACUNARITY + 3.1;
  }
  return out;
}

/** nebula.frag's R3 times (x, y, z): its columns are (0, 0.8, 0.6), (-0.8, 0.36, -0.48), (-0.6, -0.48, 0.64). */
function turnR3(x: number, y: number, z: number): [number, number, number] {
  return [-0.8 * y - 0.6 * z, 0.8 * x + 0.36 * y - 0.48 * z, 0.6 * x - 0.48 * y + 0.64 * z];
}

/** Smooth value noise in doubles, 0 to 1, for the colour's drift by area. */
function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash3(ix, iy, seed);
  const b = hash3(ix + 1, iy, seed);
  const c = hash3(ix, iy + 1, seed);
  const d = hash3(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** How much the sky's colours turn at sky place `x`, `y` (radians), `area` (fx.skyArea) strong. */
export function areaTurn(x: number, y: number, area: number): number {
  if (area === 0) return 0;
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 0.012;
  for (let o = 0; o < 3; o++) {
    sum += amp * valueNoise(x * f + 40, y * f + 9, 2311 + o);
    total += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return (sum / total - 0.5) * 7 * area;
}

/**
 * The colour's turn at `x`, `y` and how it changes per unit each way, into `out`: nebula.frag
 * turns by these over a cache, which is far too small for the drift to bend across it.
 */
export function areaTurnAround(
  x: number,
  y: number,
  area: number,
  out: Float32Array,
): Float32Array {
  const d = 0.5;
  out[0] = areaTurn(x, y, area);
  out[1] = (areaTurn(x + d, y, area) - areaTurn(x - d, y, area)) / (2 * d);
  out[2] = (areaTurn(x, y + d, area) - areaTurn(x, y - d, area)) / (2 * d);
  return out;
}

/**
 * The texture samples of sky.frag, in its order: noise (star clouds, lanes, mottling, warm dust,
 * blue areas) and stars (sizes from the tile, `fx.fineStarSize` units across, times `tile`).
 * Each is turned by `angle` and spans `span` units (or `tile` tiles), offset by `offset`.
 */
export const SKY_SAMPLES: readonly {
  angle: number;
  span: number;
  tile: boolean;
  offset: number;
}[] = [
  { angle: 0, span: 15, tile: false, offset: 0 },
  { angle: 0.9, span: 8.7, tile: false, offset: 0.31 },
  { angle: 2.1, span: 6.1, tile: false, offset: 0.57 },
  { angle: 1.3, span: 3.3, tile: false, offset: 0.77 },
  { angle: 2.6, span: 7.7, tile: false, offset: 0.41 },
  { angle: 0.4, span: 23, tile: false, offset: 0.13 },
  { angle: 0, span: 1.6, tile: true, offset: 0 },
  { angle: 1.1, span: 1.13, tile: true, offset: 0.37 },
  { angle: 2.3, span: 0.79, tile: true, offset: 0.71 },
  { angle: 0.6, span: 0.5, tile: true, offset: 0.21 },
  { angle: 1.7, span: 0.26, tile: true, offset: 0.53 },
];

/**
 * Each sample's start at the camera's sky place `x`, `y` (the texture's uv there, wrapped into
 * 0 to 1: the textures repeat) and its turn and scale, four numbers a sample, into `out`.
 */
export function skySampleStarts(
  x: number,
  y: number,
  tile: number,
  out: Float32Array,
): Float32Array {
  const t = Math.max(0.2, tile);
  SKY_SAMPLES.forEach((s, k) => {
    const span = s.tile ? s.span * t : s.span;
    const c = Math.cos(s.angle) / span;
    const n = Math.sin(s.angle) / span;
    out[k * 4] = wrapPeriod(c * x - n * y + s.offset, 1);
    out[k * 4 + 1] = wrapPeriod(n * x + c * y + s.offset, 1);
    out[k * 4 + 2] = c;
    out[k * 4 + 3] = n;
  });
  return out;
}

/* ---- the nebula cache ---- */

/** A cache's middle and size (sky units) and screen px per unit when it was drawn. */
export interface CacheArea {
  cx: number;
  cy: number;
  uw: number;
  uh: number;
  ppu: number;
}

/** The cache reaches this share of the screen's longer side past each edge, CSS px. */
export function cacheMargin(width: number, height: number): number {
  return 0.25 * Math.max(width, height);
}

/** A cache round `cx`, `cy` at `ppu` for a `width` × `height` screen. */
export function cacheArea(
  cx: number,
  cy: number,
  ppu: number,
  width: number,
  height: number,
): CacheArea {
  const m = cacheMargin(width, height);
  return { cx, cy, uw: (width + 2 * m) / ppu, uh: (height + 2 * m) / ppu, ppu };
}

/** Whether `area` holds the view at `x`, `y`, `ppu` with `slack` units to spare. */
export function cacheHolds(
  area: CacheArea,
  x: number,
  y: number,
  ppu: number,
  width: number,
  height: number,
  slack: number,
): boolean {
  return (
    Math.abs(x - area.cx) + width / 2 / ppu + slack <= area.uw / 2 &&
    Math.abs(y - area.cy) + height / 2 / ppu + slack <= area.uh / 2
  );
}

/** The zoom may change this much from a cache's before a new one is drawn. */
export const CACHE_ZOOM_RANGE = [0.84, 1.2] as const;
/** Looking this many seconds ahead of the view's motion. */
const AHEAD_S = 0.8;
const CENTRE_AHEAD_S = 1.2;

/**
 * Where to start drawing the next cache, or undefined while `latest` will do: when the zoom has
 * changed by a fifth, or the view moving at `vx`, `vy` units/s will soon near the cache's edge.
 * The new one is centred a little ahead of the motion.
 */
export function nextCacheCentre(
  latest: CacheArea,
  x: number,
  y: number,
  ppu: number,
  vx: number,
  vy: number,
  width: number,
  height: number,
): { x: number; y: number } | undefined {
  const ratio = ppu / latest.ppu;
  const margin = cacheMargin(width, height) / ppu;
  const clampTo = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
  const ax = x + clampTo(vx * AHEAD_S, margin);
  const ay = y + clampTo(vy * AHEAD_S, margin);
  if (
    ratio >= CACHE_ZOOM_RANGE[0] &&
    ratio <= CACHE_ZOOM_RANGE[1] &&
    cacheHolds(latest, ax, ay, ppu, width, height, margin * 0.15)
  ) {
    return undefined;
  }
  return {
    x: x + clampTo(vx * CENTRE_AHEAD_S, margin * 0.6),
    y: y + clampTo(vy * CENTRE_AHEAD_S, margin * 0.6),
  };
}

/** Strips a cache is drawn in: at least 12, and none taller than about 1.2 units, so each lists few nebulae. */
export function cacheStrips(uh: number): number {
  return Math.max(12, Math.min(48, Math.ceil(uh / 1.2)));
}

/* ---- the star fields ---- */

/**
 * A field of stars `back` deep behind the world (times `fx.starBack`): stars come from a hash of
 * their cell, in levels of cells each half the last; a level shows once its cells are at least
 * `spacing` px on screen (fewer with `fx.starCount` under 1), fading in, so the sky keeps an even
 * number of stars at every zoom and a frame's work stays fixed (DEC-0079). Each star sits at a
 * world place and moves and zooms by its depth about the screen's middle, so none ever jumps.
 */
export interface StarField {
  back: number;
  seed: number;
  /** Stars per cell, their size and brightness, the base spacing (screen px) and whether the brightest get spikes. */
  per: number;
  size: number;
  bright: number;
  spacing: number;
  spikes: boolean;
}

/** UI-015 rev 7's Depth stars: three fields behind the world, farthest first. */
export const STAR_FIELDS: readonly StarField[] = [
  { back: 6, seed: 2, per: 2, size: 0.8, bright: 0.95, spacing: 90, spikes: false },
  { back: 2, seed: 3, per: 2, size: 0.95, bright: 1.1, spacing: 150, spikes: false },
  { back: 0.6, seed: 4, per: 1, size: 1.2, bright: 1.3, spacing: 200, spikes: true },
];

const LEVELS = 12;
const TOP_CELL = 65536;
/** Stars this far past the screen's edge are still placed, px. */
const STAR_EDGE = 8;

/** Called for each star on screen: its screen place, brightness rank 0 to 1, fade-in and a hash for its colour. */
export type StarVisit = (x: number, y: number, b: number, fade: number, hue: number) => void;

/**
 * Visits the stars of `field` on a `width` × `height` screen with the camera at world `camX`,
 * `camY` and `zoom`; returns how many. `depth` (fx.starBack) scales how far back it sits and
 * `count` (fx.starCount) how many stars it has.
 */
export function visitFieldStars(
  field: StarField,
  camX: number,
  camY: number,
  zoom: number,
  width: number,
  height: number,
  depth: number,
  count: number,
  visit: StarVisit,
): number {
  const scale = depthScale(zoom, field.back * Math.max(0.05, depth));
  const spacing = field.spacing / Math.sqrt(Math.max(0.05, count));
  const halfW = width / 2 / scale;
  const halfH = height / 2 / scale;
  let seen = 0;
  for (let lv = 0; lv < LEVELS; lv++) {
    const c = TOP_CELL / 2 ** lv;
    const onScreen = c * scale;
    if (onScreen < spacing) break;
    const fade = Math.min(1, (onScreen - spacing) / spacing);
    const x0 = Math.floor((camX - halfW) / c);
    const x1 = Math.floor((camX + halfW) / c);
    const y0 = Math.floor((camY - halfH) / c);
    const y1 = Math.floor((camY + halfH) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        for (let k = 0; k < field.per; k++) {
          const salt = field.seed * 101 + lv * 13 + k;
          const x = width / 2 + ((cx + hash3(cx, cy, salt)) * c - camX) * scale;
          const y = height / 2 + ((cy + hash3(cx, cy, salt + 7)) * c - camY) * scale;
          if (x < -STAR_EDGE || y < -STAR_EDGE || x > width + STAR_EDGE || y > height + STAR_EDGE)
            continue;
          seen++;
          visit(x, y, hash3(cx, cy, salt + 11), fade, hash3(cx, cy, salt + 23));
        }
      }
    }
  }
  return seen;
}
