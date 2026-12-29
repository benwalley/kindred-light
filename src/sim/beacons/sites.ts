import type { Tuning } from '../../config/tuning';
import { hashName, RngStream } from '../rng';
import { createRockList, PLANET_KEYS, RockField } from '../rocks';

/**
 * Where the beacons are (PH4.3, WLD-10, DEC-0115, DEC-0118): one in each square cell of a grid
 * `beacons.spacing` screens wide, placed from the seed. Home's cell (0, 0), round the origin
 * where you start, has none: home is its light. Each beacon sits at random in its cell's middle
 * half, `beacons.clear` px clear of every planet and rock; after `TRIES` places that all touch
 * one, it takes the last. Nothing but the seed and tuning decides a place, so a beacon is never
 * saved, only its light (GEN-04).
 *
 * No trigonometry (SIM-03): places are sums and products of seeded numbers. Cells already worked
 * out are remembered in a small table, so asking for the same few cells every step costs a
 * lookup; the table never grows (DEC-0079).
 */
export interface BeaconSite {
  /** The beacon's ID: its cell, packed (`beaconId`). */
  id: number;
  /** Its cell. */
  cx: number;
  cy: number;
  /** Where it is, world px. */
  x: number;
  y: number;
  /** Whether there is a beacon: false only for home's cell. */
  real: boolean;
}

/** Places tried before a beacon takes the last even if it touches a planet. */
const TRIES = 10;
/** Cells remembered: a power of two. */
const CACHED = 64;
const NAME = hashName('beacons');

/** A beacon's ID from its cell: x and y, each offset into 16 bits. */
export function beaconId(cx: number, cy: number): number {
  return (((cx + 32768) & 0xffff) * 65536 + ((cy + 32768) & 0xffff)) >>> 0;
}

/** World px across a cell of the beacons' grid. */
export function cellPx(beacons: Tuning['beacons'], field: Tuning['field']): number {
  return Math.max(1, beacons.spacing * field.screen);
}

/** The cell round world `x` (home's cell spans half a cell either side of the origin). */
export function cellOf(v: number, size: number): number {
  return Math.floor(v / size + 0.5);
}

export class BeaconSites {
  private readonly rng = new RngStream();
  private readonly rocks = createRockList(64);
  private readonly field = new RockField();
  private readonly full = new Uint8Array(CACHED);
  private readonly keyX = new Int32Array(CACHED);
  private readonly keyY = new Int32Array(CACHED);
  private readonly siteX = new Float64Array(CACHED);
  private readonly siteY = new Float64Array(CACHED);
  private seed = Number.NaN;
  private size = Number.NaN;
  private clear = Number.NaN;
  /** The planet tuning the places were worked out with: a change can move planets. */
  private readonly planets = new Float64Array(PLANET_KEYS.length).fill(Number.NaN);
  /** The first beacon: the nearest to home of the four round it (NaN until worked out). */
  private firstX = Number.NaN;
  private firstY = Number.NaN;
  private readonly scratch: BeaconSite = { id: 0, cx: 0, cy: 0, x: 0, y: 0, real: false };

  /**
   * Cell `cx`, `cy`'s beacon, written into `out` (a shared scratch site when left out: copy what
   * you need before the next call).
   */
  site(
    seed: number,
    beacons: Tuning['beacons'],
    field: Tuning['field'],
    cx: number,
    cy: number,
    out: BeaconSite = this.scratch,
  ): BeaconSite {
    this.check(seed, beacons, field);
    out.id = beaconId(cx, cy);
    out.cx = cx;
    out.cy = cy;
    out.real = !(cx === 0 && cy === 0);
    if (!out.real) {
      out.x = field.startPlanetX;
      out.y = field.startPlanetY;
      return out;
    }
    const slot = (Math.imul(cx, 0x9e3779b1) ^ Math.imul(cy, 0x85ebca77)) & (CACHED - 1);
    if (this.full[slot] !== 1 || this.keyX[slot] !== cx || this.keyY[slot] !== cy) {
      this.place(seed, field, cx, cy, slot);
    }
    out.x = this.siteX[slot] ?? 0;
    out.y = this.siteY[slot] ?? 0;
    return out;
  }

  /**
   * Whether cell `cx`, `cy` holds the first beacon, the one nearest home of the four round it,
   * which starts `beacons.firstFill` full (onboarding, WLD-10).
   */
  isFirst(
    seed: number,
    beacons: Tuning['beacons'],
    field: Tuning['field'],
    cx: number,
    cy: number,
  ): boolean {
    if (Math.abs(cx) + Math.abs(cy) !== 1) return false;
    this.check(seed, beacons, field);
    if (Number.isNaN(this.firstX)) {
      let best = Infinity;
      for (const [ax, ay] of NEIGHBOURS) {
        const s = this.site(seed, beacons, field, ax, ay);
        const dx = s.x - field.startPlanetX;
        const dy = s.y - field.startPlanetY;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          this.firstX = ax;
          this.firstY = ay;
        }
      }
    }
    return cx === this.firstX && cy === this.firstY;
  }

  /** Forgets every place when the seed or a number that moves beacons changes. */
  private check(seed: number, beacons: Tuning['beacons'], field: Tuning['field']): void {
    const size = cellPx(beacons, field);
    let same = seed === this.seed && size === this.size && beacons.clear === this.clear;
    for (let k = 0; k < PLANET_KEYS.length && same; k++) {
      same = field[PLANET_KEYS[k] as (typeof PLANET_KEYS)[number]] === this.planets[k];
    }
    if (same) return;
    this.seed = seed;
    this.size = size;
    this.clear = beacons.clear;
    PLANET_KEYS.forEach((key, k) => {
      this.planets[k] = field[key];
    });
    this.full.fill(0);
    this.firstX = Number.NaN;
    this.firstY = Number.NaN;
  }

  private place(seed: number, field: Tuning['field'], cx: number, cy: number, slot: number): void {
    const size = this.size;
    const clear = Math.max(0, this.clear);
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
    for (let k = 0; k < TRIES; k++) {
      x = x0 + rng.next() * half;
      y = y0 + rng.next() * half;
      if (this.clearAt(x, y, clear)) break;
    }
    this.full[slot] = 1;
    this.keyX[slot] = cx;
    this.keyY[slot] = cy;
    this.siteX[slot] = x;
    this.siteY[slot] = y;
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

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** What `litAt` needs to know: the seed and which beacons are lit. */
export interface LitWorld {
  readonly seed: number;
  readonly beaconsLit: { has(id: number): boolean; readonly size: number };
}

/**
 * Whether world `x`, `y` is in a lit beacon's light (WLD-11): within `beacons.radius` of a lit
 * beacon in its cell or the eight round it, which are all that can reach while the radius is
 * under 1.25 cells. Unlit cells cost one set lookup each.
 */
export function litAt(
  sites: BeaconSites,
  world: LitWorld,
  beacons: Tuning['beacons'],
  field: Tuning['field'],
  x: number,
  y: number,
): boolean {
  if (world.beaconsLit.size === 0) return false;
  const size = cellPx(beacons, field);
  const ccx = cellOf(x, size);
  const ccy = cellOf(y, size);
  const r = Math.max(0, beacons.radius);
  for (let cy = ccy - 1; cy <= ccy + 1; cy++) {
    for (let cx = ccx - 1; cx <= ccx + 1; cx++) {
      if (!world.beaconsLit.has(beaconId(cx, cy))) continue;
      const s = sites.site(world.seed, beacons, field, cx, cy);
      const dx = s.x - x;
      const dy = s.y - y;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

/** The light in beacon `cx`, `cy` (`id`): what was poured in, or the first beacon's head start. */
export function fillOf(
  sites: BeaconSites,
  world: LitWorld & { readonly beaconFill: ReadonlyMap<number, number> },
  beacons: Tuning['beacons'],
  field: Tuning['field'],
  cx: number,
  cy: number,
): number {
  const id = beaconId(cx, cy);
  if (world.beaconsLit.has(id)) return Math.max(0, beacons.cost);
  const poured = world.beaconFill.get(id);
  if (poured !== undefined) return poured;
  return sites.isFirst(world.seed, beacons, field, cx, cy)
    ? Math.max(0, beacons.firstFill) * Math.max(0, beacons.cost)
    : 0;
}
