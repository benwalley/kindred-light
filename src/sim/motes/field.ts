import type { Tuning } from '../../config/tuning';
import { hashName, RngStream } from '../rng';
import { createRockList, RockField } from '../rocks';
import type { IdSet } from './taken';

/**
 * Loose light motes (PH2.5, LGT-13, DEC-0097, DEC-0098): where they lie, made tile by tile from
 * the world seed (the seeded `motes` stream, SIM-06), as the planet field is (rocks.ts).
 *
 * Each `motes.tileSize` tile holds a drift by `motes.driftChance`: `motes.driftSize` motes spread
 * over a disc of `motes.driftRadius`, thicker in the middle (UI-014); and each of `LONE_TRIES`
 * lone motes by `motes.loneChance`. None lies within `motes.clearStart` of the warm start planet
 * or within `motes.rockGap` of a planet's surface (counting how far it wanders). Each mote
 * wanders slowly round its place on a circle up to `motes.wander` wide, at up to
 * `motes.wanderPace`, so where it is depends only on the seed, the tuning and the time.
 *
 * Placing uses whole-number random draws, square roots and squared distances only, never sine
 * or cosine, so every engine places the same motes (SIM-03); every draw is made whether a mote
 * is kept or not, so tuning one rule never moves the others' motes. Nothing about motes is saved
 * but which were gathered (`IdSet`). PH4.2 replaces this with chunks of a generated world.
 *
 * A tile's motes are made once and remembered, so asking again each step costs little
 * (DEC-0077's pattern).
 */

/** Motes near somewhere, as arrays: where each is now, its ID and its twinkle phase. */
export interface MoteList {
  x: Float64Array;
  y: Float64Array;
  id: Uint32Array;
  /** 0 to 1, from the seed: for the renderer's breathing, each mote at its own pace. */
  phase: Float32Array;
  count: number;
}

export function createMoteList(capacity = 64): MoteList {
  return {
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    id: new Uint32Array(capacity),
    phase: new Float32Array(capacity),
    count: 0,
  };
}

function push(list: MoteList, x: number, y: number, id: number, phase: number): void {
  if (list.count === list.x.length) {
    const n = list.x.length * 2;
    const nx = new Float64Array(n);
    const ny = new Float64Array(n);
    const nid = new Uint32Array(n);
    const nph = new Float32Array(n);
    nx.set(list.x);
    ny.set(list.y);
    nid.set(list.id);
    nph.set(list.phase);
    list.x = nx;
    list.y = ny;
    list.id = nid;
    list.phase = nph;
  }
  const i = list.count++;
  list.x[i] = x;
  list.y[i] = y;
  list.id[i] = id;
  list.phase[i] = phase;
}

const MOTES_STREAM = hashName('motes');
/** The most motes a drift can hold (`motes.driftSize`'s top): draws are made for all of them. */
export const DRIFT_MAX = 48;
/** Lone motes a tile may hold, each by `motes.loneChance`. */
export const LONE_TRIES = 8;
/** Room per tile: a full drift and every lone mote. IDs keep 6 bits for a mote's place in its tile. */
export const PER_TILE = DRIFT_MAX + LONE_TRIES;
/** Tries at a point in a disc (rejection sampling, SIM-03); the middle if none lands. */
const DISC_TRIES = 4;
/** Tiles the field remembers (a power of two). */
const CACHED_TILES = 1024;
/** Tiles one `gather` may scan, so a huge box can't make a frame crawl. */
const MAX_TILES = 1024;
const TAU = Math.PI * 2;

/** The motes and field tuning a tile's motes come from: a change to any remakes every tile. */
const MOTE_KEYS = [
  'tileSize',
  'driftChance',
  'driftSize',
  'driftRadius',
  'loneChance',
  'clearStart',
  'rockGap',
  'wander',
  'wanderPace',
] as const;
const FIELD_KEYS = [
  'tileSize',
  'firstChance',
  'secondChance',
  'minRadius',
  'radiusRange',
  'gap',
  'clearStart',
  'startPlanetX',
  'startPlanetY',
  'startPlanetRadius',
  'startPlanetGap',
  'hearthX',
  'hearthY',
  'hearthRadius',
] as const;

/**
 * A tile's ID part: 13 bits of each tile coordinate and 6 for the mote, so IDs are unique within
 * 8,192 tiles (8,192 km at 1,000 px) in each direction, far past the test field.
 */
export function moteId(tx: number, ty: number, k: number): number {
  return (((tx & 0x1fff) << 19) | ((ty & 0x1fff) << 6) | (k & 0x3f)) >>> 0;
}

export class MoteField {
  private readonly rng = new RngStream();
  private readonly planets = new RockField();
  private readonly near = createRockList();
  private readonly cacheTx = new Int32Array(CACHED_TILES);
  private readonly cacheTy = new Int32Array(CACHED_TILES);
  private readonly cacheFull = new Uint8Array(CACHED_TILES);
  /** How many motes each cached tile has, and each mote's place, wander and ID. */
  readonly count = new Uint8Array(CACHED_TILES);
  readonly placeX = new Float64Array(CACHED_TILES * PER_TILE);
  readonly placeY = new Float64Array(CACHED_TILES * PER_TILE);
  readonly wander = new Float64Array(CACHED_TILES * PER_TILE);
  readonly pace = new Float64Array(CACHED_TILES * PER_TILE);
  readonly phase = new Float64Array(CACHED_TILES * PER_TILE);
  readonly id = new Uint32Array(CACHED_TILES * PER_TILE);
  private cacheSeed = NaN;
  private readonly cacheMotes = new Float64Array(MOTE_KEYS.length).fill(NaN);
  private readonly cacheField = new Float64Array(FIELD_KEYS.length).fill(NaN);

  /**
   * Fills `out` with every mote not in `taken` whose place at sim time `seconds` is inside the
   * box from (`minX`, `minY`) to (`maxX`, `maxY`). Allocates only to grow `out`.
   */
  gather(
    seed: number,
    motes: Tuning['motes'],
    field: Tuning['field'],
    seconds: number,
    taken: IdSet,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    out: MoteList,
  ): MoteList {
    out.count = 0;
    const size = motes.tileSize;
    if (!(size > 0)) return out;
    const pad = Math.max(0, motes.wander);
    const tx0 = Math.floor((minX - pad) / size);
    const tx1 = Math.floor((maxX + pad) / size);
    const ty0 = Math.floor((minY - pad) / size);
    const ty1 = Math.floor((maxY + pad) / size);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES) return out;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const slot = this.tile(seed, motes, field, tx, ty);
        const count = this.count[slot] ?? 0;
        for (let k = 0; k < count; k++) {
          const c = slot * PER_TILE + k;
          const id = this.id[c] ?? 0;
          if (taken.has(id)) continue;
          const x = this.xAt(c, seconds);
          const y = this.yAt(c, seconds);
          if (x < minX || x > maxX || y < minY || y > maxY) continue;
          push(out, x, y, id, ((this.phase[c] ?? 0) / TAU) % 1);
        }
      }
    }
    return out;
  }

  /** Where mote `c` (a tile slot × `PER_TILE` + its index) is at sim time `seconds`. */
  xAt(c: number, seconds: number): number {
    return (
      (this.placeX[c] ?? 0) +
      Math.cos((this.phase[c] ?? 0) + seconds * (this.pace[c] ?? 0)) * (this.wander[c] ?? 0)
    );
  }

  yAt(c: number, seconds: number): number {
    return (
      (this.placeY[c] ?? 0) +
      Math.sin((this.phase[c] ?? 0) + seconds * (this.pace[c] ?? 0)) * (this.wander[c] ?? 0)
    );
  }

  /** The cache slot holding tile (`tx`, `ty`)'s motes, made now if it isn't there. */
  tile(
    seed: number,
    motes: Tuning['motes'],
    field: Tuning['field'],
    tx: number,
    ty: number,
  ): number {
    this.checkCache(seed, motes, field);
    const slot =
      ((Math.imul(tx, 0x9e3779b1) ^ Math.imul(ty, 0x85ebca77)) >>> 0) & (CACHED_TILES - 1);
    if (this.cacheFull[slot] === 1 && this.cacheTx[slot] === tx && this.cacheTy[slot] === ty) {
      return slot;
    }
    this.cacheFull[slot] = 1;
    this.cacheTx[slot] = tx;
    this.cacheTy[slot] = ty;
    this.make(seed, motes, field, tx, ty, slot);
    return slot;
  }

  private make(
    seed: number,
    motes: Tuning['motes'],
    field: Tuning['field'],
    tx: number,
    ty: number,
    slot: number,
  ): void {
    const rng = this.rng.reset(seed, MOTES_STREAM, tx, ty);
    const size = motes.tileSize;
    const spread = Math.max(0, motes.driftRadius);
    const wanderMost = Math.max(0, motes.wander);
    const paceMost = Math.max(0, motes.wanderPace);
    const gap = Math.max(0, motes.rockGap) + wanderMost;
    const clear = Math.max(0, motes.clearStart);
    // The planets near this tile, to keep motes off them.
    const x0 = tx * size;
    const y0 = ty * size;
    this.planets.gather(
      seed,
      field,
      x0 - spread,
      y0 - spread,
      x0 + size + spread,
      y0 + size + spread,
      gap,
      0,
      this.near,
    );
    const near = this.near;
    const base = slot * PER_TILE;
    let made = 0;
    const keep = (x: number, y: number, k: number): void => {
      const wander = rng.next() * wanderMost;
      const pace = (0.35 + 0.65 * rng.next()) * paceMost * (rng.next() < 0.5 ? -1 : 1);
      const phase = rng.next() * TAU;
      if (!(k >= 0)) return;
      if (clear > 0 && closer(x, y, field.startPlanetX, field.startPlanetY, clear)) return;
      for (let j = 0; j < near.count; j++) {
        if (closer(x, y, near.x[j] ?? 0, near.y[j] ?? 0, (near.r[j] ?? 0) + gap)) return;
      }
      const c = base + made++;
      this.placeX[c] = x;
      this.placeY[c] = y;
      this.wander[c] = wander;
      this.pace[c] = pace;
      this.phase[c] = phase;
      this.id[c] = moteId(tx, ty, k);
    };
    // A drift: its middle well inside the tile, its motes over a disc, thicker in the middle.
    const hasDrift = rng.next() < motes.driftChance;
    const inset = Math.min(0.5, spread / Math.max(1, size));
    const cx = (tx + inset + (1 - 2 * inset) * rng.next()) * size;
    const cy = (ty + inset + (1 - 2 * inset) * rng.next()) * size;
    const wanted = hasDrift ? Math.min(DRIFT_MAX, Math.max(0, Math.round(motes.driftSize))) : 0;
    for (let k = 0; k < DRIFT_MAX; k++) {
      let u = 0;
      let v = 0;
      let found = false;
      for (let t = 0; t < DISC_TRIES; t++) {
        const a = rng.next() * 2 - 1;
        const b = rng.next() * 2 - 1;
        if (!found && a * a + b * b <= 1) {
          u = a;
          v = b;
          found = true;
        }
      }
      const thick = 0.4 + 0.6 * rng.next();
      keep(cx + u * thick * spread, cy + v * thick * spread, k < wanted ? k : -1);
    }
    // Lone motes, anywhere in the tile.
    for (let k = 0; k < LONE_TRIES; k++) {
      const on = rng.next() < motes.loneChance;
      const x = (tx + rng.next()) * size;
      const y = (ty + rng.next()) * size;
      keep(x, y, on ? DRIFT_MAX + k : -1);
    }
    this.count[slot] = made;
  }

  /** Forgets every tile when the seed or the tuning a tile depends on changed. */
  private checkCache(seed: number, motes: Tuning['motes'], field: Tuning['field']): void {
    let same = seed === this.cacheSeed;
    for (let k = 0; k < MOTE_KEYS.length; k++) {
      const v = motes[MOTE_KEYS[k] ?? 'tileSize'];
      if (v !== this.cacheMotes[k]) {
        this.cacheMotes[k] = v;
        same = false;
      }
    }
    for (let k = 0; k < FIELD_KEYS.length; k++) {
      const v = field[FIELD_KEYS[k] ?? 'tileSize'];
      if (v !== this.cacheField[k]) {
        this.cacheField[k] = v;
        same = false;
      }
    }
    if (same) return;
    this.cacheSeed = seed;
    this.cacheFull.fill(0);
  }
}

/** Whether (`x`, `y`) is closer than `d` to (`cx`, `cy`), without a square root. */
function closer(x: number, y: number, cx: number, cy: number, d: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < d * d;
}
