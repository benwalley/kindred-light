import type { Tuning } from '../config/tuning';
import { CONTENT } from '../content';
import { hashName, RngStream, type Rng } from './rng';

/**
 * The rings' planets (PH4.2, DEC-0107, DEC-0110, DEC-0111), as mockup UI-016 rev 2 approved them:
 * few planets, very far apart, now and then two or three in a group, with fields of small rocks
 * between, in rings round home whose planets grow bigger farther out (Grows), each ring in its own
 * colours (Rings), mixing over a band at each edge (Blend). `RockField` gathers from this when
 * `field.layout` is 1; `prototypes/rings/ring-field.ts` is the mockup's version.
 *
 * Rings 1, 2 and 3 each have their own grid of planet cells `field.spacing` screens wide (ring 3
 * and beyond × `field.outerSpacing`): a cell holds a planet by `field.planetChance`, in its middle
 * (`field.cellInset` in from each side), `field.ringNMinRadius` plus up to `field.ringNRadiusRange`
 * wide, and by `field.groupChance` one or two smaller companions close by. A planet is kept only
 * where its ring is: across a band `field.band` screens wide round each edge (content/rings) it
 * picks its ring by a weight that ramps through the band (GEN-03), its companions going with it,
 * and an outer ring's planet gives way to an inner ring's within `field.outerGap`. Rock fields
 * have a grid of their own, `field.spacing` screens wide: a cell holds a field by
 * `field.rockFieldChance`, dropped where it would come within `field.rockFieldClear` of a planet
 * or within `field.homeClear` of home. Nothing lies within `field.homeClear` screens of home but
 * the start planet (and the hearth, until PH4.4).
 *
 * Scale (DEC-0079): a cell depends only on the seed, its grid and its coordinates (GEN-01,
 * GEN-02), so cells are made in any order, only near where they are asked for, and remembered in a
 * fixed-size cache: nothing grows with the area explored. Positions use whole-number hashing, the
 * four arithmetic operations and square roots only, never trigonometry, so every engine makes the
 * same world (SIM-03).
 */

/** Looks (`RockList.look`): after the test field's three hues, start planet and hearth. */
export const RING_LOOK0 = 5;
/** Hues each ring's planets are drawn from. */
export const RING_HUES = 3;
/** Rings with planets of their own; the ones after look like the last (until their content). */
export const PLANET_RINGS = 3;
/** Rocks in rock fields. */
export const ROCK_LOOK = RING_LOOK0 + PLANET_RINGS * RING_HUES;

/** A planet and its companions: at most this many from one cell. */
const PER_CELL = 3;
/** Rocks in one field, at most (the tuning allows fewer). */
const PER_FIELD = 120;
/** Cells each grid remembers (powers of two). */
const CACHED_CELLS = 1024;
const CACHED_FIELDS = 256;
/** Cells one gather may scan, so a huge box can't make a step crawl. */
const MAX_CELLS = 4096;
/** Tries to find a direction or a point by rejection (each try succeeds 78% of the time). */
const TRIES = 12;

const STREAMS = [hashName('ring1'), hashName('ring2'), hashName('ring3')];
const ROCK_STREAM = hashName('rockFields');

/** Ring edges in screens from home: where ring 1 ends, then ring 2 (content/rings, by order). */
const EDGES: readonly number[] = [...CONTENT.rings.entries]
  .sort((a, b) => a.order - b.order)
  .slice(0, PLANET_RINGS - 1)
  .map((ring) => ring.toScreens);

/** One grid's remembered cells: which cell each slot holds and its bodies. */
class CellCache {
  readonly cx: Int32Array;
  readonly cy: Int32Array;
  readonly full: Uint8Array;
  readonly count: Uint8Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly r: Float64Array;
  readonly id: Uint32Array;
  readonly look: Uint8Array;

  constructor(
    readonly slots: number,
    readonly per: number,
  ) {
    this.cx = new Int32Array(slots);
    this.cy = new Int32Array(slots);
    this.full = new Uint8Array(slots);
    this.count = new Uint8Array(slots);
    this.x = new Float64Array(slots * per);
    this.y = new Float64Array(slots * per);
    this.r = new Float64Array(slots * per);
    this.id = new Uint32Array(slots * per);
    this.look = new Uint8Array(slots * per);
  }

  slot(cx: number, cy: number): number {
    return ((Math.imul(cx, 0x9e3779b1) ^ Math.imul(cy, 0x85ebca77)) >>> 0) & (this.slots - 1);
  }

  /** Whether `slot` holds cell (`cx`, `cy`). */
  has(slot: number, cx: number, cy: number): boolean {
    return this.full[slot] === 1 && this.cx[slot] === cx && this.cy[slot] === cy;
  }

  claim(slot: number, cx: number, cy: number): void {
    this.full[slot] = 1;
    this.cx[slot] = cx;
    this.cy[slot] = cy;
    this.count[slot] = 0;
  }

  /** Whether a disc clears every body in `slot` by `gap`, surface to surface. */
  clears(slot: number, x: number, y: number, r: number, gap: number): boolean {
    const count = this.count[slot] ?? 0;
    const base = slot * this.per;
    for (let k = 0; k < count; k++) {
      const d = (this.r[base + k] ?? 0) + r + gap;
      if (closer(x, y, this.x[base + k] ?? 0, this.y[base + k] ?? 0, d)) return false;
    }
    return true;
  }

  add(slot: number, x: number, y: number, r: number, id: number, look: number): void {
    const k = this.count[slot] ?? 0;
    const c = slot * this.per + k;
    this.x[c] = x;
    this.y[c] = y;
    this.r[c] = r;
    this.id[c] = id;
    this.look[c] = look;
    this.count[slot] = k + 1;
  }

  forget(): void {
    this.full.fill(0);
  }
}

/** Where a gather puts what it finds (a `RockList`'s push). */
export type Push = (x: number, y: number, r: number, id: number, look: number) => void;

/** A unit direction, by rejection from the square (no trigonometry, SIM-03). */
const dir = { x: 1, y: 0 };
function direction(rng: Rng): void {
  for (let t = 0; t < TRIES; t++) {
    const u = rng.next() * 2 - 1;
    const v = rng.next() * 2 - 1;
    const s = u * u + v * v;
    if (s > 0.0001 && s <= 1) {
      const d = Math.sqrt(s);
      dir.x = u / d;
      dir.y = v / d;
      return;
    }
  }
  dir.x = 1;
  dir.y = 0;
}

/** Whether (`x`, `y`) is closer than `d` to (`cx`, `cy`), without a square root. */
function closer(x: number, y: number, cx: number, cy: number, d: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < d * d;
}

/** murmur3's finaliser: a bijection on 32-bit words that spreads every bit. */
function fmix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * A body's ID from its grid, cell and place in the cell, each mixed in after the one before (one
 * XOR of products would give mirrored cells the same ID).
 */
function bodyId(grid: number, cx: number, cy: number, k: number): number {
  let h = fmix(Math.imul(grid + 1, 0x9e3779b1) + k);
  h = fmix(h ^ cx);
  h = fmix(Math.imul(h ^ cy, 0x27d4eb2f));
  // The top two IDs are the start planet's and the hearth's.
  return h >= 0xfffffffd ? 0xfffffffc : h;
}

/** The rings' planets and rock fields near a box. See the file's comment. */
export class RingsField {
  private readonly planets = [0, 1, 2].map(() => new CellCache(CACHED_CELLS, PER_CELL));
  private readonly fields = new CellCache(CACHED_FIELDS, PER_FIELD);
  /**
   * A stream and scratch per grid: making a cell can make an inner ring's cells part way through
   * (to give way to their planets), which must not touch the outer cell's draws or candidates.
   */
  private readonly rngs = [0, 1, 2].map(() => new RngStream());
  private readonly rockRng = new RngStream();
  private readonly wantX = [0, 1, 2].map(() => new Float64Array(PER_CELL));
  private readonly wantY = [0, 1, 2].map(() => new Float64Array(PER_CELL));
  private readonly wantR = [0, 1, 2].map(() => new Float64Array(PER_CELL));
  private readonly wantHue = [0, 1, 2].map(() => new Uint8Array(PER_CELL));

  /** Forgets every cell (the seed or the planets' tuning changed). */
  forget(): void {
    for (const cache of this.planets) cache.forget();
    this.fields.forget();
  }

  /** The ring (0-based, the last for everything past it) a body at `d` px with draw `u` is in. */
  static ringPick(field: Tuning['field'], d: number, u: number): number {
    const half = (field.band * field.screen) / 2;
    for (let i = 0; i < EDGES.length; i++) {
      const edge = (EDGES[i] ?? 0) * field.screen;
      if (d < edge - half) return i;
      if (d < edge + half) {
        const w = half > 0 ? (d - (edge - half)) / (2 * half) : 1;
        return u < w ? i + 1 : i;
      }
    }
    return EDGES.length;
  }

  /**
   * Calls `push` for every planet and rock whose disc, widened by `padPx` + `padRadii` × its
   * radius, overlaps the box. Allocates nothing.
   */
  gather(
    seed: number,
    field: Tuning['field'],
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    padPx: number,
    padRadii: number,
    push: Push,
  ): void {
    for (let ring = 0; ring < PLANET_RINGS; ring++) {
      if (!(field.planetChance > 0)) break;
      const size = cellSize(field, ring);
      const reach = padPx + groupReach(field, ring) * (1 + padRadii);
      const cx0 = Math.floor((minX - reach) / size);
      const cx1 = Math.floor((maxX + reach) / size);
      const cy0 = Math.floor((minY - reach) / size);
      const cy1 = Math.floor((maxY + reach) / size);
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > MAX_CELLS) continue;
      const cache = this.planets[ring] as CellCache;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          if (!mayHold(field, ring, cx, cy, size)) continue;
          const slot = this.planetCell(seed, field, ring, cx, cy);
          emit(cache, slot, minX, minY, maxX, maxY, padPx, padRadii, push);
        }
      }
    }
    if (field.rockFieldChance > 0 && field.rockFieldMinRocks + field.rockFieldRocksRange >= 1) {
      const size = field.spacing * field.screen;
      const most = field.rockMinRadius + field.rockRadiusRange;
      const grow = Math.max(1, field.rockGrowRing2, field.rockGrowRing3);
      const reach =
        padPx + field.rockFieldRadius + field.rockFieldRadiusRange + most * grow * (2 + padRadii);
      const cx0 = Math.floor((minX - reach) / size);
      const cx1 = Math.floor((maxX + reach) / size);
      const cy0 = Math.floor((minY - reach) / size);
      const cy1 = Math.floor((maxY + reach) / size);
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > MAX_CELLS) return;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const slot = this.rockCell(seed, field, cx, cy);
          emit(this.fields, slot, minX, minY, maxX, maxY, padPx, padRadii, push);
        }
      }
    }
  }

  /** The slot holding ring `ring`'s cell (`cx`, `cy`), made now if it isn't there. */
  private planetCell(
    seed: number,
    field: Tuning['field'],
    ring: number,
    cx: number,
    cy: number,
  ): number {
    const cache = this.planets[ring] as CellCache;
    const slot = cache.slot(cx, cy);
    if (cache.has(slot, cx, cy)) return slot;
    cache.claim(slot, cx, cy);
    const rng = (this.rngs[ring] as RngStream).reset(seed, STREAMS[ring] ?? 0, cx, cy);
    const wantX = this.wantX[ring] as Float64Array;
    const wantY = this.wantY[ring] as Float64Array;
    const wantR = this.wantR[ring] as Float64Array;
    const wantHue = this.wantHue[ring] as Uint8Array;
    const size = cellSize(field, ring);
    const inset = Math.min(0.49, Math.max(0, field.cellInset));
    const [minR, rangeR] = radii(field, ring);
    // Every draw is made whether or not a planet is kept, so tuning one rule never moves the
    // others' planets.
    const keep = rng.next() < field.planetChance;
    const x = (cx + inset + (1 - 2 * inset) * rng.next()) * size;
    const y = (cy + inset + (1 - 2 * inset) * rng.next()) * size;
    const r = minR + rng.next() * rng.next() * rangeR;
    const u = rng.next();
    const grouped = rng.next() < field.groupChance;
    const pair = rng.next() < field.groupPairChance;
    const companions = grouped ? (pair ? 1 : 2) : 0;
    wantX[0] = x;
    wantY[0] = y;
    wantR[0] = r;
    wantHue[0] = hue(rng);
    for (let j = 1; j < PER_CELL; j++) {
      const cr = r * (field.companionSize + rng.next() * field.companionSizeRange);
      const gap = field.companionGap + rng.next() * field.companionGapRange;
      wantHue[j] = hue(rng);
      direction(rng);
      wantX[j] = x + dir.x * (r + cr + gap);
      wantY[j] = y + dir.y * (r + cr + gap);
      wantR[j] = cr;
    }
    if (!keep) return slot;
    // The whole group goes with its first planet's ring.
    if (RingsField.ringPick(field, Math.sqrt(x * x + y * y), u) !== ring) return slot;
    const homeClear = field.homeClear * field.screen;
    for (let j = 0; j <= companions; j++) {
      const px = wantX[j] ?? 0;
      const py = wantY[j] ?? 0;
      const pr = wantR[j] ?? 0;
      if (!(pr > 0)) continue;
      if (closer(px, py, 0, 0, Math.max(homeClear, field.clearStart) + pr)) continue;
      if (nearFixed(field, px, py, pr)) continue;
      if (!cache.clears(slot, px, py, pr, field.gap)) continue;
      // An outer ring's planet gives way to an inner ring's near it.
      if (ring > 0 && !this.clearOfRing(seed, field, ring - 1, px, py, pr, field.outerGap))
        continue;
      const look = RING_LOOK0 + ring * RING_HUES + (wantHue[j] ?? 0);
      cache.add(slot, px, py, pr, bodyId(ring, cx, cy, j), look);
    }
    return slot;
  }

  /** Whether a disc clears ring `ring`'s planets by `gap`, surface to surface. */
  private clearOfRing(
    seed: number,
    field: Tuning['field'],
    ring: number,
    x: number,
    y: number,
    r: number,
    gap: number,
  ): boolean {
    const size = cellSize(field, ring);
    const reach = r + gap + groupReach(field, ring);
    const cache = this.planets[ring] as CellCache;
    for (let cy = Math.floor((y - reach) / size); cy <= Math.floor((y + reach) / size); cy++) {
      for (let cx = Math.floor((x - reach) / size); cx <= Math.floor((x + reach) / size); cx++) {
        if (!mayHold(field, ring, cx, cy, size)) continue;
        const slot = this.planetCell(seed, field, ring, cx, cy);
        if (!cache.clears(slot, x, y, r, gap)) return false;
      }
    }
    return true;
  }

  /** The slot holding rock cell (`cx`, `cy`)'s field, made now if it isn't there. */
  private rockCell(seed: number, field: Tuning['field'], cx: number, cy: number): number {
    const cache = this.fields;
    const slot = cache.slot(cx, cy);
    if (cache.has(slot, cx, cy)) return slot;
    cache.claim(slot, cx, cy);
    const rng = this.rockRng.reset(seed, ROCK_STREAM, cx, cy);
    const size = field.spacing * field.screen;
    const on = rng.next() < field.rockFieldChance;
    const fx = (cx + 0.2 + 0.6 * rng.next()) * size;
    const fy = (cy + 0.2 + 0.6 * rng.next()) * size;
    const radius = field.rockFieldRadius + rng.next() * field.rockFieldRadiusRange;
    const n = Math.min(
      PER_FIELD,
      Math.max(
        0,
        Math.floor(field.rockFieldMinRocks + rng.next() * (field.rockFieldRocksRange + 1)),
      ),
    );
    if (!on) return slot;
    const d = Math.sqrt(fx * fx + fy * fy);
    if (d < field.homeClear * field.screen + radius) return slot;
    if (nearFixed(field, fx, fy, radius)) return slot;
    for (let ring = 0; ring < PLANET_RINGS; ring++) {
      if (!this.clearOfRing(seed, field, ring, fx, fy, radius, field.rockFieldClear)) return slot;
    }
    const ring = RingsField.ringPick(field, d, 0.5);
    const grow = ring === 0 ? 1 : ring === 1 ? field.rockGrowRing2 : field.rockGrowRing3;
    for (let k = 0; k < n; k++) {
      const rr = (field.rockMinRadius + rng.next() * rng.next() * field.rockRadiusRange) * grow;
      // A point in the field's disc, by rejection from its square.
      let px = 0;
      let py = 0;
      let found = false;
      for (let t = 0; t < TRIES && !found; t++) {
        px = rng.next() * 2 - 1;
        py = rng.next() * 2 - 1;
        found = px * px + py * py <= 1;
      }
      if (!found) continue;
      const x = fx + px * radius;
      const y = fy + py * radius;
      if (!(rr > 0) || !cache.clears(slot, x, y, rr, field.rockGap)) continue;
      cache.add(slot, x, y, rr, bodyId(PLANET_RINGS, cx, cy, k), ROCK_LOOK);
    }
    return slot;
  }
}

function emit(
  cache: CellCache,
  slot: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  padPx: number,
  padRadii: number,
  push: Push,
): void {
  const count = cache.count[slot] ?? 0;
  const base = slot * cache.per;
  for (let k = 0; k < count; k++) {
    const c = base + k;
    const x = cache.x[c] ?? 0;
    const y = cache.y[c] ?? 0;
    const r = cache.r[c] ?? 0;
    const pad = padPx + r * (1 + padRadii);
    if (x + pad < minX || x - pad > maxX || y + pad < minY || y - pad > maxY) continue;
    push(x, y, r, cache.id[c] ?? 0, cache.look[c] ?? 0);
  }
}

function hue(rng: Rng): number {
  return Math.min(RING_HUES - 1, Math.floor(rng.next() * RING_HUES));
}

function cellSize(field: Tuning['field'], ring: number): number {
  return field.spacing * field.screen * (ring >= PLANET_RINGS - 1 ? field.outerSpacing : 1);
}

function radii(field: Tuning['field'], ring: number): [number, number] {
  if (ring === 0) return [field.ring1MinRadius, field.ring1RadiusRange];
  if (ring === 1) return [field.ring2MinRadius, field.ring2RadiusRange];
  return [field.ring3MinRadius, field.ring3RadiusRange];
}

/** How far from its cell's planet a group can reach. */
function groupReach(field: Tuning['field'], ring: number): number {
  const [minR, rangeR] = radii(field, ring);
  const most = minR + rangeR;
  const companion = most * (field.companionSize + field.companionSizeRange);
  return most + 2 * companion + field.companionGap + field.companionGapRange;
}

/** Whether a disc comes too near the start planet or the hearth. */
function nearFixed(field: Tuning['field'], x: number, y: number, r: number): boolean {
  const s = field.startPlanetRadius;
  if (s > 0 && closer(x, y, field.startPlanetX, field.startPlanetY, s + r + field.startPlanetGap)) {
    return true;
  }
  const h = field.hearthRadius;
  return h > 0 && closer(x, y, field.hearthX, field.hearthY, h + r + field.startPlanetGap);
}

/** Whether any of cell (`cx`, `cy`) can hold ring `ring`'s planets (its band and groups too). */
function mayHold(
  field: Tuning['field'],
  ring: number,
  cx: number,
  cy: number,
  size: number,
): boolean {
  const x0 = cx * size;
  const y0 = cy * size;
  const nx = Math.max(x0, Math.min(0, x0 + size));
  const ny = Math.max(y0, Math.min(0, y0 + size));
  const fx = Math.max(Math.abs(x0), Math.abs(x0 + size));
  const fy = Math.max(Math.abs(y0), Math.abs(y0 + size));
  const dMin = Math.sqrt(nx * nx + ny * ny);
  const dMax = Math.sqrt(fx * fx + fy * fy);
  const half = (field.band * field.screen) / 2 + groupReach(field, ring);
  const start = ring <= 0 ? -Infinity : (EDGES[ring - 1] ?? 0) * field.screen;
  const end = ring >= EDGES.length ? Infinity : (EDGES[ring] ?? 0) * field.screen;
  return dMax >= start - half && dMin <= end + half;
}
