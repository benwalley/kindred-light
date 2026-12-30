import type { Tuning } from '../../config/tuning';
import { hashName, RngStream } from '../rng';
import { RingsField } from '../rings-field';
import { createRockList, PLANET_KEYS, RockField } from '../rocks';
import { CRYSTAL_KINDS } from '../state';

/**
 * Where the glowing rocks are (PH4.7, PRG-09, DEC-0127, mockup UI-021): one group of them in each
 * square cell of a grid `crystals.spacing` screens wide, placed from the seed. Home's cell (0, 0)
 * has none. A group sits at random in its cell's middle half, `crystals.clear` px clear of every
 * planet (after `TRIES` places that all touch one, it takes the last). It has `crystals.rocksMin`
 * to `crystals.rocksMax` rocks within `crystals.spread` of its middle, each a little bigger each
 * ring out, and each holds a crystal (`crystals.holdChance`, any kind alike) or nothing. Nothing
 * but the seed and tuning decides any of it, so only which rocks are mined is saved (GEN-04): what
 * a rock holds is found, never rolled again.
 *
 * No trigonometry (SIM-03): places are sums and products of seeded numbers. Cells already worked
 * out are remembered in a small table, so asking for the same few cells every step costs a lookup;
 * the table never grows (DEC-0079).
 */

/** The most rocks a group can have (a rock's index fits in 4 bits of its ID). */
export const MAX_ROCKS = 9;

export interface RockSite {
  /** The group's ID: its cell, packed (`siteId`). */
  id: number;
  cx: number;
  cy: number;
  /** Its middle, world px. */
  x: number;
  y: number;
  /** False only for home's cell, which has none. */
  real: boolean;
  /** The ring it is in, 1 for the first: its crystals are richer farther out. */
  ring: number;
  /** How many rocks. */
  count: number;
  /** Each rock's place and radius, world px, and the kind of crystal it holds or -1. */
  readonly rx: Float64Array;
  readonly ry: Float64Array;
  readonly rr: Float64Array;
  readonly kind: Int8Array;
}

export function createRockSite(): RockSite {
  return {
    id: 0,
    cx: 0,
    cy: 0,
    x: 0,
    y: 0,
    real: false,
    ring: 1,
    count: 0,
    rx: new Float64Array(MAX_ROCKS),
    ry: new Float64Array(MAX_ROCKS),
    rr: new Float64Array(MAX_ROCKS),
    kind: new Int8Array(MAX_ROCKS),
  };
}

/** Places tried before a group takes the last even if it touches a planet. */
const TRIES = 10;
/** Places tried for each rock before it takes the last. */
const ROCK_TRIES = 12;
/** Rocks keep at least this far apart, surface to surface, px: room for sparks between. */
const ROCK_GAP = 18;
/** Cells remembered: a power of two. */
const CACHED = 64;
const NAME = hashName('crystals');
/** Cells are packed 12 bits a side: ±2,048 cells, thousands of screens each way. */
const SIDE = 4096;
const HALF_SIDE = 2048;

/** A group of glowing rocks' ID from its cell. */
export function siteId(cx: number, cy: number): number {
  return ((cx + HALF_SIDE) & (SIDE - 1)) * SIDE + ((cy + HALF_SIDE) & (SIDE - 1));
}
/** A rock's ID: its group's and its index there. */
export function rockId(site: number, k: number): number {
  return site * 16 + k;
}
/** The group of rocks that rock `id` is in. */
export function siteOfRock(id: number): number {
  return Math.floor(id / 16);
}
/** Rock `id`'s index in its group. */
export function indexOfRock(id: number): number {
  return id % 16;
}
/** The cell of group `site`. */
export function cellOfSite(site: number): { cx: number; cy: number } {
  return { cx: Math.floor(site / SIDE) - HALF_SIDE, cy: (site % SIDE) - HALF_SIDE };
}

/** World px across a cell of the glowing rocks' grid. */
export function rockCellPx(crystals: Tuning['crystals'], field: Tuning['field']): number {
  return Math.max(1, crystals.spacing * field.screen);
}

/** The cell round world `v` (home's cell spans half a cell either side of the origin). */
export function rockCellOf(v: number, size: number): number {
  return Math.floor(v / size + 0.5);
}

const SITE_KEYS = [
  'spacing',
  'clear',
  'rocksMin',
  'rocksMax',
  'spread',
  'size',
  'sizeGrow',
  'holdChance',
] as const;

export class RockSites {
  private readonly rng = new RngStream();
  private readonly rocks = createRockList(64);
  private readonly field = new RockField();
  private readonly full = new Uint8Array(CACHED);
  private readonly keyX = new Int32Array(CACHED);
  private readonly keyY = new Int32Array(CACHED);
  private readonly cache: RockSite[] = Array.from({ length: CACHED }, createRockSite);
  private seed = Number.NaN;
  private readonly keys = new Float64Array(SITE_KEYS.length + PLANET_KEYS.length + 1).fill(
    Number.NaN,
  );
  private readonly scratch = createRockSite();

  /**
   * Cell `cx`, `cy`'s group of rocks, copied into `out` (a shared scratch site when left out: copy
   * what you need before the next call).
   */
  site(
    seed: number,
    tuning: Tuning,
    cx: number,
    cy: number,
    out: RockSite = this.scratch,
  ): RockSite {
    this.check(seed, tuning);
    const slot = (Math.imul(cx, 0x9e3779b1) ^ Math.imul(cy, 0x85ebca77)) & (CACHED - 1);
    if (this.full[slot] !== 1 || this.keyX[slot] !== cx || this.keyY[slot] !== cy) {
      this.place(seed, tuning, cx, cy, slot);
    }
    const from = this.cache[slot] as RockSite;
    out.id = from.id;
    out.cx = from.cx;
    out.cy = from.cy;
    out.x = from.x;
    out.y = from.y;
    out.real = from.real;
    out.ring = from.ring;
    out.count = from.count;
    out.rx.set(from.rx);
    out.ry.set(from.ry);
    out.rr.set(from.rr);
    out.kind.set(from.kind);
    return out;
  }

  /** Group `id`'s rocks, as `site` does. */
  siteById(seed: number, tuning: Tuning, id: number, out?: RockSite): RockSite {
    const { cx, cy } = cellOfSite(id);
    return this.site(seed, tuning, cx, cy, out);
  }

  /** Forgets every place when the seed or a number that moves rocks or planets changes. */
  private check(seed: number, tuning: Tuning): void {
    const { crystals, field } = tuning;
    const k = this.keys;
    let same = seed === this.seed && k[0] === field.screen;
    let j = 1;
    for (const key of SITE_KEYS) same = same && k[j++] === crystals[key];
    for (const key of PLANET_KEYS) same = same && k[j++] === field[key];
    if (same) return;
    this.seed = seed;
    j = 0;
    k[j++] = field.screen;
    for (const key of SITE_KEYS) k[j++] = crystals[key];
    for (const key of PLANET_KEYS) k[j++] = field[key];
    this.full.fill(0);
  }

  private place(seed: number, tuning: Tuning, cx: number, cy: number, slot: number): void {
    const { crystals, field } = tuning;
    const site = this.cache[slot] as RockSite;
    this.full[slot] = 1;
    this.keyX[slot] = cx;
    this.keyY[slot] = cy;
    site.id = siteId(cx, cy);
    site.cx = cx;
    site.cy = cy;
    site.real = !(cx === 0 && cy === 0);
    site.count = 0;
    if (!site.real) {
      site.x = 0;
      site.y = 0;
      return;
    }
    const size = rockCellPx(crystals, field);
    const spread = Math.max(0, crystals.spread);
    const clear = Math.max(0, crystals.clear) + spread;
    // The cell's middle half.
    const x0 = (cx - 0.25) * size;
    const y0 = (cy - 0.25) * size;
    const half = size * 0.5;
    this.field.gather(
      seed,
      field,
      x0 - clear,
      y0 - clear,
      x0 + half + clear,
      y0 + half + clear,
      clear,
      0,
      this.rocks,
    );
    const rng = this.rng.reset(seed, NAME, cx, cy);
    let x = 0;
    let y = 0;
    let clearOf = false;
    for (let k = 0; k < TRIES && !clearOf; k++) {
      x = x0 + rng.next() * half;
      y = y0 + rng.next() * half;
      clearOf = this.clearAt(x, y, clear);
    }
    site.x = x;
    site.y = y;
    // No room clear of planets in this cell: no rocks here.
    if (!clearOf) {
      site.real = false;
      return;
    }
    site.ring = RingsField.ringPick(field, Math.sqrt(x * x + y * y), 0.5) + 1;
    const lo = Math.max(1, Math.min(MAX_ROCKS, Math.round(crystals.rocksMin)));
    const hi = Math.max(lo, Math.min(MAX_ROCKS, Math.round(crystals.rocksMax)));
    const count = lo + Math.min(hi - lo, Math.floor(rng.next() * (hi - lo + 1)));
    const grow = 1 + Math.max(0, crystals.sizeGrow) * (site.ring - 1);
    const base = Math.max(1, crystals.size) * grow;
    for (let k = 0; k < count; k++) {
      const r = base * (0.85 + 0.3 * rng.next());
      let px = x;
      let py = y;
      for (let t = 0; t < ROCK_TRIES; t++) {
        // A place in the disc of radius `spread` (a point in its square, kept if inside).
        let ux = rng.next() * 2 - 1;
        let uy = rng.next() * 2 - 1;
        if (ux * ux + uy * uy > 1) {
          ux *= 0.7;
          uy *= 0.7;
        }
        px = k === 0 ? x + ux * spread * 0.25 : x + ux * spread;
        py = k === 0 ? y + uy * spread * 0.25 : y + uy * spread;
        let ok = true;
        for (let j = 0; j < k && ok; j++) {
          const dx = (site.rx[j] ?? 0) - px;
          const dy = (site.ry[j] ?? 0) - py;
          const reach = (site.rr[j] ?? 0) + r + ROCK_GAP;
          ok = dx * dx + dy * dy >= reach * reach;
        }
        if (ok) break;
      }
      site.rx[k] = px;
      site.ry[k] = py;
      site.rr[k] = r;
      site.kind[k] =
        rng.next() < crystals.holdChance
          ? Math.min(CRYSTAL_KINDS - 1, Math.floor(rng.next() * CRYSTAL_KINDS))
          : -1;
    }
    site.count = count;
  }

  private clearAt(x: number, y: number, clear: number): boolean {
    const r = this.rocks;
    for (let k = 0; k < r.count; k++) {
      const dx = (r.x[k] ?? 0) - x;
      const dy = (r.y[k] ?? 0) - y;
      const reach = (r.r[k] ?? 0) + clear;
      if (dx * dx + dy * dy < reach * reach) return false;
    }
    return true;
  }
}

/** One set of sites per world: the sim, its queries and the renderer each keep their own. */
export function createRockSites(): RockSites {
  return new RockSites();
}
