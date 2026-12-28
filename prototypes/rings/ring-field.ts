/**
 * Mockup UI-016's planets: rings 1 to 3 around home, each with its own planet sizes, spacing and
 * colours (DEC-0107, PH4.2). It takes the place of the game's RockField (build.mjs swaps the
 * class), so the real sim flies, avoids and collides with these planets, and the real renderer
 * draws them. The start planet and the hearth stay where the test field puts them.
 *
 * Each ring has its own grid of cells; a cell makes its planets from the seed alone, so they are
 * the same every time. A planet is kept only if its place belongs to its ring: across an edge band
 * (Edge: Blend) each planet picks a ring by a weight that ramps through the band (GEN-03, WLD-02);
 * with Edge: Sharp the edge is a circle. An outer ring's planet is dropped if it would overlap an
 * inner ring's, so the two grids never collide.
 */
import type { Tuning } from '../../src/config/tuning';
import { hashName, RngStream } from '../../src/sim/rng';
import type { RockList } from '../../src/sim/rocks';

export type LayoutId = 'even' | 'grows' | 'clusters';
export type EdgeId = 'blend' | 'sharp';

/** How one ring makes its planets. */
interface RingPlanets {
  /** Cell size, px. */
  cell: number;
  /** Scattered planets: chance of a first, second and third in a cell. */
  chances: readonly number[];
  minR: number;
  rangeR: number;
  /** Surface to surface, px. */
  gap: number;
  /** Clusters: a group of planets round a point in the cell. */
  cluster?: { chance: number; min: number; max: number; spread: number };
  /** A giant with small moons round it. */
  giant?: { chance: number; minR: number; rangeR: number; moons: number; moonMin: number; moonRange: number };
}

const EVEN: RingPlanets = { cell: 520, chances: [0.75, 0.35], minR: 20, rangeR: 84, gap: 40 };

/** Per layout, rings 1, 2 and 3 (3 goes on outward in the mockup). */
export const LAYOUTS: Record<LayoutId, readonly [RingPlanets, RingPlanets, RingPlanets]> = {
  // The PH1 test field everywhere: rings differ only by colour.
  even: [EVEN, EVEN, EVEN],
  // Small and sparse near home, medium and closer in ring 2, big and roomy in ring 3.
  grows: [
    { cell: 620, chances: [0.6, 0.15], minR: 14, rangeR: 38, gap: 70 },
    { cell: 520, chances: [0.8, 0.45, 0.12], minR: 22, rangeR: 72, gap: 40 },
    { cell: 780, chances: [0.85, 0.35], minR: 44, rangeR: 96, gap: 90 },
  ],
  // Lone planets near home, groups with open lanes between in ring 2, giants with moons in ring 3.
  clusters: [
    { cell: 640, chances: [0.5, 0.1], minR: 16, rangeR: 44, gap: 60 },
    {
      cell: 1300,
      chances: [0.12],
      minR: 18,
      rangeR: 46,
      gap: 26,
      cluster: { chance: 0.8, min: 3, max: 7, spread: 300 },
    },
    {
      cell: 1150,
      chances: [0.15],
      minR: 16,
      rangeR: 30,
      gap: 60,
      giant: { chance: 0.75, minR: 96, rangeR: 44, moons: 4, moonMin: 9, moonRange: 16 },
    },
  ],
};

/** What the mockup's switches set; build.mjs's RockField reads it. */
export const RING_CONFIG = {
  layout: 'grows' as LayoutId,
  edge: 'blend' as EdgeId,
  /** px per screen: ring 1 ends at 3 screens, ring 2 at 8, ring 3 at 15 (world.md). */
  screen: 1300,
  /** Edge: Blend's band, screens wide. */
  band: 1.5,
};

/** Ring edges in screens from home (content/rings.ts). */
export const RING_EDGES = [3, 8, 15] as const;
/** The first look of ring planets: 0 to 2 are the game's hues, 3 the start planet, 4 the hearth. */
export const RING_LOOK0 = 5;
/** Hues per ring. */
export const HUES_PER_RING = 3;

/** Distance from home where ring `i` (0-based) ends, px; Infinity past ring 3's grid. */
export function ringEnd(i: number): number {
  return i >= 2 ? Infinity : (RING_EDGES[i] ?? 0) * RING_CONFIG.screen;
}
function ringStart(i: number): number {
  return i <= 0 ? -Infinity : ringEnd(i - 1);
}
function halfBand(): number {
  return RING_CONFIG.edge === 'blend' ? (RING_CONFIG.band * RING_CONFIG.screen) / 2 : 0;
}

/** Which ring (0-based, 2 for ring 3 and beyond) a planet at distance `d` with draw `u` picks. */
export function ringPick(d: number, u: number): number {
  const half = halfBand();
  for (let i = 0; i < 2; i++) {
    const edge = ringEnd(i);
    if (d < edge - half) return i;
    if (d < edge + half) {
      // Through the band the chance of the outer ring ramps from 0 to 1.
      const w = half > 0 ? (d - (edge - half)) / (2 * half) : 1;
      return u < w ? i + 1 : i;
    }
  }
  return 2;
}

/** The ring a place is in, for the map's bands (no draw: the band's middle). */
export function ringAt(d: number): number {
  return ringPick(d, 0.5);
}

interface Planet {
  x: number;
  y: number;
  r: number;
  look: number;
  id: number;
}

const rng = new RngStream();
const STREAMS = [hashName('ui016-ring1'), hashName('ui016-ring2'), hashName('ui016-ring3')];
/** Cells kept before the cache is emptied (the map can visit many). */
const CACHE_MAX = 60000;
const cache = new Map<number, Planet[]>();
let cacheSeed = NaN;
let cacheKey = '';

function key(ring: number, cx: number, cy: number): number {
  return (ring * 131072 + (cx + 65536)) * 131072 + (cy + 65536);
}

/** A planet's surface keeps clear of every other's by `gap`. */
function clear(list: readonly Planet[], x: number, y: number, r: number, gap: number): boolean {
  for (const p of list) {
    const dx = p.x - x;
    const dy = p.y - y;
    const d = p.r + r + gap;
    if (dx * dx + dy * dy < d * d) return false;
  }
  return true;
}

function cellPlanets(seed: number, field: Tuning['field'], ring: number, cx: number, cy: number): Planet[] {
  const k = key(ring, cx, cy);
  const hit = cache.get(k);
  if (hit) return hit;
  const spec = LAYOUTS[RING_CONFIG.layout][ring] as RingPlanets;
  const size = spec.cell;
  const made: Planet[] = [];
  cache.set(k, made);
  const r0 = rng.reset(seed, STREAMS[ring] ?? 0, cx, cy);
  const x0 = cx * size;
  const y0 = cy * size;
  // Candidates in the cell; each is checked below.
  const want: { x: number; y: number; r: number }[] = [];
  const inside = (r: number, gap: number): [number, number] => {
    // Kept inside its cell by half a gap, so cells of one grid never overlap.
    const m = r + gap / 2;
    const span = Math.max(0, size - 2 * m);
    return [x0 + m + r0.next() * span, y0 + m + r0.next() * span];
  };
  const radius = (min: number, range: number): number => min + r0.next() * r0.next() * range;
  if (spec.giant && r0.next() < spec.giant.chance) {
    const g = spec.giant;
    const r = g.minR + r0.next() * g.rangeR;
    const reach = r * 3.4 + g.moonMin + g.moonRange;
    const m = reach + spec.gap / 2;
    const span = Math.max(0, size - 2 * m);
    const gx = x0 + m + r0.next() * span;
    const gy = y0 + m + r0.next() * span;
    want.push({ x: gx, y: gy, r });
    const moons = Math.floor(r0.next() * (g.moons + 1));
    for (let j = 0; j < moons; j++) {
      const mr = g.moonMin + r0.next() * g.moonRange;
      const a = r0.next() * Math.PI * 2;
      const d = r * (1.7 + r0.next() * 1.6) + mr;
      want.push({ x: gx + Math.cos(a) * d, y: gy + Math.sin(a) * d, r: mr });
    }
  }
  if (spec.cluster && r0.next() < spec.cluster.chance) {
    const c = spec.cluster;
    const n = c.min + Math.floor(r0.next() * (c.max - c.min + 1));
    const m = c.spread + spec.minR + spec.rangeR + spec.gap / 2;
    const span = Math.max(0, size - 2 * m);
    const ccx = x0 + m + r0.next() * span;
    const ccy = y0 + m + r0.next() * span;
    for (let j = 0; j < n; j++) {
      const r = radius(spec.minR, spec.rangeR);
      const a = r0.next() * Math.PI * 2;
      const d = Math.sqrt(r0.next()) * c.spread;
      want.push({ x: ccx + Math.cos(a) * d, y: ccy + Math.sin(a) * d, r });
    }
  }
  for (const chance of spec.chances) {
    const keep = r0.next() < chance;
    const r = radius(spec.minR, spec.rangeR);
    const [x, y] = inside(r, spec.gap);
    if (keep) want.push({ x, y, r });
  }
  let n = 0;
  for (const p of want) {
    const u = r0.next();
    const hue = Math.min(HUES_PER_RING - 1, Math.floor(r0.next() * HUES_PER_RING));
    n++;
    const d = Math.sqrt(p.x * p.x + p.y * p.y);
    if (ringPick(d, u) !== ring) continue;
    if (d < field.clearStart + p.r) continue;
    const sg = field.startPlanetRadius + p.r + field.startPlanetGap;
    if (field.startPlanetRadius > 0 && near(p, field.startPlanetX, field.startPlanetY, sg)) continue;
    const hg = field.hearthRadius + p.r + field.startPlanetGap;
    if (field.hearthRadius > 0 && near(p, field.hearthX, field.hearthY, hg)) continue;
    if (!clear(made, p.x, p.y, p.r, spec.gap * 0.5)) continue;
    // An outer ring's planet gives way to the inner ring's planets near it.
    if (ring > 0 && !clearOfRing(seed, field, ring - 1, p)) continue;
    made.push({
      ...p,
      look: RING_LOOK0 + ring * HUES_PER_RING + hue,
      id: ((ring + 1) * 0x3c6ef372 + cx * 0x9e3779b1 + cy * 0x85ebca77 + n * 0x27d4eb2f) >>> 0,
    });
  }
  return made;
}

function near(p: { x: number; y: number }, x: number, y: number, d: number): boolean {
  const dx = p.x - x;
  const dy = p.y - y;
  return dx * dx + dy * dy < d * d;
}

function largest(ring: number): number {
  const s = LAYOUTS[RING_CONFIG.layout][ring] as RingPlanets;
  return Math.max(s.minR + s.rangeR, s.giant ? s.giant.minR + s.giant.rangeR : 0);
}

function clearOfRing(seed: number, field: Tuning['field'], ring: number, p: Planet | { x: number; y: number; r: number }): boolean {
  const spec = LAYOUTS[RING_CONFIG.layout][ring] as RingPlanets;
  const reach = p.r + largest(ring) + 40;
  const size = spec.cell;
  for (let cy = Math.floor((p.y - reach) / size); cy <= Math.floor((p.y + reach) / size); cy++) {
    for (let cx = Math.floor((p.x - reach) / size); cx <= Math.floor((p.x + reach) / size); cx++) {
      if (!cellMayHold(ring, cx, cy, size)) continue;
      if (!clear(cellPlanets(seed, field, ring, cx, cy), p.x, p.y, p.r, 30)) return false;
    }
  }
  return true;
}

/** Whether any of a cell can lie in ring `ring` (with its band). */
function cellMayHold(ring: number, cx: number, cy: number, size: number): boolean {
  const x0 = cx * size;
  const y0 = cy * size;
  const nx = Math.max(x0, Math.min(0, x0 + size));
  const ny = Math.max(y0, Math.min(0, y0 + size));
  const dMin = Math.sqrt(nx * nx + ny * ny);
  const fx = Math.max(Math.abs(x0), Math.abs(x0 + size));
  const fy = Math.max(Math.abs(y0), Math.abs(y0 + size));
  const dMax = Math.sqrt(fx * fx + fy * fy);
  const half = halfBand() + largest(ring) * 4;
  return dMax >= ringStart(ring) - half && dMin <= ringEnd(ring) + half;
}

function pushRock(list: RockList, p: Planet): void {
  if (list.count === list.x.length) {
    const n = Math.max(16, list.x.length * 2);
    const grow = <T extends Float64Array | Uint32Array | Uint8Array>(a: T, make: (n: number) => T): T => {
      const b = make(n);
      b.set(a);
      return b;
    };
    list.x = grow(list.x, (m) => new Float64Array(m));
    list.y = grow(list.y, (m) => new Float64Array(m));
    list.r = grow(list.r, (m) => new Float64Array(m));
    list.id = grow(list.id, (m) => new Uint32Array(m));
    list.look = grow(list.look, (m) => new Uint8Array(m));
  }
  const i = list.count++;
  list.x[i] = p.x;
  list.y[i] = p.y;
  list.r[i] = p.r;
  list.id[i] = p.id;
  list.look[i] = p.look;
}

const START_PLANET_ID = 0xfffffffe;
const HEARTH_ID = 0xfffffffd;

/** Every planet (start planet, hearth, ring planets) near a box, as RockField.gather does. */
export class RingField {
  gather(
    seed: number,
    field: Tuning['field'],
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    padPx: number,
    padRadii: number,
    out: RockList,
  ): RockList {
    out.count = 0;
    const k = `${RING_CONFIG.layout}|${RING_CONFIG.edge}|${RING_CONFIG.screen}|${RING_CONFIG.band}|${field.clearStart}|${field.hearthX}|${field.hearthY}`;
    if (seed !== cacheSeed || k !== cacheKey || cache.size > CACHE_MAX) {
      cache.clear();
      cacheSeed = seed;
      cacheKey = k;
    }
    const fixed: [number, number, number, number, number][] = [
      [field.startPlanetX, field.startPlanetY, field.startPlanetRadius, START_PLANET_ID, 3],
      [field.hearthX, field.hearthY, field.hearthRadius, HEARTH_ID, 4],
    ];
    for (const [x, y, r, id, look] of fixed) {
      if (!(r > 0)) continue;
      const pad = padPx + r * (1 + padRadii);
      if (x + pad >= minX && x - pad <= maxX && y + pad >= minY && y - pad <= maxY) {
        pushRock(out, { x, y, r, id, look });
      }
    }
    for (let ring = 0; ring < 3; ring++) {
      const size = (LAYOUTS[RING_CONFIG.layout][ring] as RingPlanets).cell;
      const reach = padPx + largest(ring) * (1 + padRadii);
      const cx0 = Math.floor((minX - reach) / size);
      const cx1 = Math.floor((maxX + reach) / size);
      const cy0 = Math.floor((minY - reach) / size);
      const cy1 = Math.floor((maxY + reach) / size);
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 200000) continue;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          if (!cellMayHold(ring, cx, cy, size)) continue;
          for (const p of cellPlanets(seed, field, ring, cx, cy)) {
            const pad = padPx + p.r * (1 + padRadii);
            if (p.x + pad < minX || p.x - pad > maxX || p.y + pad < minY || p.y - pad > maxY) continue;
            pushRock(out, p);
          }
        }
      }
    }
    return out;
  }
}
