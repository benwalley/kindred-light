/**
 * Mockup UI-016's planets, rev 2: few planets, very far apart, now and then two or three in a
 * group, with rock fields between (DEC-0110), in rings 1 to 3 round home whose planets grow bigger
 * farther out (Grows), each ring in its own colours (Rings), the rings mixing over a band (Blend):
 * the owner's picks from rev 1 (DEC-0107, PH4.2). It takes the place of the game's RockField
 * (build.mjs swaps the class), so the real sim flies, avoids and collides with these planets and
 * rocks, and the real renderer draws them. The empty planet you settle (the test field's start
 * planet) is the only thing near home; the hearth is left out.
 *
 * Each ring has its own grid of big cells, about one planet a cell, so planets sit about Spread
 * screens apart; a cell makes its planets from the seed alone, so they are the same every time.
 * A planet is kept only if its place belongs to its ring: across an edge band each planet picks a
 * ring by a weight that ramps through the band (GEN-03, WLD-02). Rock fields have a grid of their
 * own, and a field is dropped where it would come near a planet or home.
 */
import type { Tuning } from '../../src/config/tuning';
import { hashName, RngStream } from '../../src/sim/rng';
import type { RockList } from '../../src/sim/rocks';

export type SpreadId = 'apart' | 'far' | 'veryfar';
export type RocksId = 'none' | 'some' | 'many';
export type GroupsId = 'none' | 'rare' | 'some';

/** About how far apart planets are, screens. */
export const SPREADS: Record<SpreadId, number> = { apart: 1.8, far: 2.6, veryfar: 3.6 };
/** The chance of a rock field in each rock cell (one cell per planet cell's size). */
export const ROCKS: Record<RocksId, number> = { none: 0, some: 0.22, many: 0.5 };
/** The chance a planet has one or two others close by. */
export const GROUPS: Record<GroupsId, number> = { none: 0, rare: 0.12, some: 0.3 };

/** Grows, rev 1's pick: small planets near home, medium in ring 2, big in ring 3. */
const SIZES = [
  { minR: 16, rangeR: 40 },
  { minR: 24, rangeR: 72 },
  { minR: 44, rangeR: 96 },
] as const;
/** Ring 3 is a little roomier still. */
const RING_SPREAD = [1, 1, 1.15] as const;
/** A rock field: its radius, how many rocks, how big (× by ring: rocks grow outward too). */
const FIELD = { minR: 180, rangeR: 320, min: 12, range: 26, rockMin: 4, rockRange: 11, grow: [1, 1.3, 1.6] } as const;
/** How far a rock field keeps from any planet's surface, px. */
const FIELD_CLEAR = 220;
/** A group's companions sit this far out (surface to surface, px). */
const GROUP_GAP = { min: 120, range: 300 } as const;

/** What the mockup's switches set; build.mjs's RockField reads it. */
export const RING_CONFIG = {
  spread: 'veryfar' as SpreadId,
  rocks: 'some' as RocksId,
  groups: 'rare' as GroupsId,
  /** px per screen: ring 1 ends at 3 screens, ring 2 at 8, ring 3 at 15 (world.md). */
  screen: 1300,
  /** The mixing band between rings, screens wide. */
  band: 1.5,
  /** Nothing but your empty planet this close to home, screens. */
  homeClear: 1.5,
};

/** Ring edges in screens from home (content/rings.ts). */
export const RING_EDGES = [3, 8, 15] as const;
/** The first look of ring planets: 0 to 2 are the game's hues, 3 the start planet, 4 the hearth. */
export const RING_LOOK0 = 5;
/** Hues per ring. */
export const HUES_PER_RING = 3;
/** Rocks in rock fields, after the ring planets' looks. */
export const ROCK_LOOK = RING_LOOK0 + 3 * HUES_PER_RING;

/** Distance from home where ring `i` (0-based) ends, px; Infinity past ring 3's grid. */
export function ringEnd(i: number): number {
  return i >= 2 ? Infinity : (RING_EDGES[i] ?? 0) * RING_CONFIG.screen;
}
function ringStart(i: number): number {
  return i <= 0 ? -Infinity : ringEnd(i - 1);
}
function halfBand(): number {
  return (RING_CONFIG.band * RING_CONFIG.screen) / 2;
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

/** The ring a place is in, for the map and the chip (no draw: the band's middle). */
export function ringAt(d: number): number {
  return ringPick(d, 0.5);
}

/** Planet cell size for ring `ring`, px. */
function cellSize(ring: number): number {
  return SPREADS[RING_CONFIG.spread] * RING_CONFIG.screen * (RING_SPREAD[ring] ?? 1);
}
function rockCell(): number {
  return SPREADS[RING_CONFIG.spread] * RING_CONFIG.screen;
}
function homeClearPx(): number {
  return RING_CONFIG.homeClear * RING_CONFIG.screen;
}

interface Planet {
  x: number;
  y: number;
  r: number;
  look: number;
  id: number;
}

const rng = new RngStream();
const STREAMS = [hashName('ui016-ring1'), hashName('ui016-ring2'), hashName('ui016-ring3'), hashName('ui016-rocks')];
/** Grid 3 is the rock fields'. */
const ROCK_GRID = 3;
/** Cells kept before the cache is emptied (the map can visit many). */
const CACHE_MAX = 60000;
const cache = new Map<number, Planet[]>();
let cacheSeed = NaN;
let cacheKey = '';

function key(grid: number, cx: number, cy: number): number {
  return (grid * 131072 + (cx + 65536)) * 131072 + (cy + 65536);
}

/** A body's surface keeps clear of every other's by `gap`. */
function clear(list: readonly Planet[], x: number, y: number, r: number, gap: number): boolean {
  for (const p of list) {
    const dx = p.x - x;
    const dy = p.y - y;
    const d = p.r + r + gap;
    if (dx * dx + dy * dy < d * d) return false;
  }
  return true;
}

function near(p: { x: number; y: number }, x: number, y: number, d: number): boolean {
  const dx = p.x - x;
  const dy = p.y - y;
  return dx * dx + dy * dy < d * d;
}

function largest(ring: number): number {
  const s = SIZES[ring] ?? SIZES[2];
  return s.minR + s.rangeR;
}
/** How far from its cell's planet a group reaches. */
function groupReach(ring: number): number {
  return largest(ring) * 3 + GROUP_GAP.min + GROUP_GAP.range;
}

function cellPlanets(seed: number, field: Tuning['field'], ring: number, cx: number, cy: number): Planet[] {
  const k = key(ring, cx, cy);
  const hit = cache.get(k);
  if (hit) return hit;
  const made: Planet[] = [];
  cache.set(k, made);
  const size = cellSize(ring);
  const r0 = rng.reset(seed, STREAMS[ring] ?? 0, cx, cy);
  const spec = SIZES[ring] ?? SIZES[2];
  const keep = r0.next() < 0.85;
  // Kept in the cell's middle 70%, so neighbours are never much closer than a third of Spread.
  const x = (cx + 0.15 + r0.next() * 0.7) * size;
  const y = (cy + 0.15 + r0.next() * 0.7) * size;
  const r = spec.minR + r0.next() * r0.next() * spec.rangeR;
  const u = r0.next();
  const hue = Math.min(HUES_PER_RING - 1, Math.floor(r0.next() * HUES_PER_RING));
  const grouped = r0.next() < GROUPS[RING_CONFIG.groups];
  const want: { x: number; y: number; r: number; hue: number }[] = [{ x, y, r, hue }];
  if (grouped) {
    const n = r0.next() < 0.6 ? 1 : 2;
    let a = r0.next() * Math.PI * 2;
    for (let j = 0; j < n; j++) {
      const cr = r * (0.45 + r0.next() * 0.5);
      const d = r + cr + GROUP_GAP.min + r0.next() * GROUP_GAP.range;
      want.push({
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        r: cr,
        hue: Math.min(HUES_PER_RING - 1, Math.floor(r0.next() * HUES_PER_RING)),
      });
      a += 1.6 + r0.next() * 2;
    }
  }
  if (!keep) return made;
  // The whole group goes with its first planet's ring.
  if (ringPick(Math.hypot(x, y), u) !== ring) return made;
  let n = 0;
  for (const p of want) {
    n++;
    const d = Math.hypot(p.x, p.y);
    if (d < homeClearPx() + p.r) continue;
    const sg = field.startPlanetRadius + p.r + field.startPlanetGap;
    if (field.startPlanetRadius > 0 && near(p, field.startPlanetX, field.startPlanetY, sg)) continue;
    if (!clear(made, p.x, p.y, p.r, 60)) continue;
    // An outer ring's planet gives way to the inner ring's planets near it.
    if (ring > 0 && !clearOfRing(seed, field, ring - 1, p, 300)) continue;
    made.push({
      x: p.x,
      y: p.y,
      r: p.r,
      look: RING_LOOK0 + ring * HUES_PER_RING + p.hue,
      id: ((ring + 1) * 0x3c6ef372 + cx * 0x9e3779b1 + cy * 0x85ebca77 + n * 0x27d4eb2f) >>> 0,
    });
  }
  return made;
}

/** Whether a body clears ring `ring`'s planets by `gap`, surface to surface. */
function clearOfRing(
  seed: number,
  field: Tuning['field'],
  ring: number,
  p: { x: number; y: number; r: number },
  gap: number,
): boolean {
  const reach = p.r + gap + groupReach(ring);
  const size = cellSize(ring);
  for (let cy = Math.floor((p.y - reach) / size); cy <= Math.floor((p.y + reach) / size); cy++) {
    for (let cx = Math.floor((p.x - reach) / size); cx <= Math.floor((p.x + reach) / size); cx++) {
      if (!cellMayHold(ring, cx, cy, size)) continue;
      if (!clear(cellPlanets(seed, field, ring, cx, cy), p.x, p.y, p.r, gap)) return false;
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
  const half = halfBand() + groupReach(ring);
  return dMax >= ringStart(ring) - half && dMin <= ringEnd(ring) + half;
}

const FIELD_REACH = FIELD.minR + FIELD.rangeR + (FIELD.rockMin + FIELD.rockRange) * 2;

/** A rock cell's field: one patch of small rocks between planets, or none. */
function cellRocks(seed: number, field: Tuning['field'], cx: number, cy: number): Planet[] {
  const k = key(ROCK_GRID, cx, cy);
  const hit = cache.get(k);
  if (hit) return hit;
  const made: Planet[] = [];
  cache.set(k, made);
  const size = rockCell();
  const r0 = rng.reset(seed, STREAMS[ROCK_GRID] ?? 0, cx, cy);
  if (r0.next() >= ROCKS[RING_CONFIG.rocks]) return made;
  const fx = (cx + 0.2 + r0.next() * 0.6) * size;
  const fy = (cy + 0.2 + r0.next() * 0.6) * size;
  const R = FIELD.minR + r0.next() * FIELD.rangeR;
  const d = Math.hypot(fx, fy);
  if (d < homeClearPx() + R) return made;
  const centre = { x: fx, y: fy, r: R };
  for (let ring = 0; ring < 3; ring++) {
    if (!clearOfRing(seed, field, ring, centre, FIELD_CLEAR)) return made;
  }
  const grow = FIELD.grow[ringAt(d)] ?? 1;
  const n = FIELD.min + Math.floor(r0.next() * FIELD.range);
  for (let j = 0; j < n; j++) {
    const a = r0.next() * Math.PI * 2;
    const t = Math.sqrt(r0.next()) * R;
    const rr = (FIELD.rockMin + r0.next() * r0.next() * FIELD.rockRange) * grow;
    const x = fx + Math.cos(a) * t;
    const y = fy + Math.sin(a) * t;
    if (!clear(made, x, y, rr, 16)) continue;
    made.push({ x, y, r: rr, look: ROCK_LOOK, id: (0x5bd1e995 + cx * 0x9e3779b1 + cy * 0x85ebca77 + j * 0x27d4eb2f) >>> 0 });
  }
  return made;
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

/** Every planet and rock (your empty planet, ring planets, rock fields) near a box, as RockField.gather does. */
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
    const c = RING_CONFIG;
    const k = `${c.spread}|${c.rocks}|${c.groups}|${c.screen}|${c.band}|${c.homeClear}|${field.startPlanetX}|${field.startPlanetY}`;
    if (seed !== cacheSeed || k !== cacheKey || cache.size > CACHE_MAX) {
      cache.clear();
      cacheSeed = seed;
      cacheKey = k;
    }
    const inBox = (p: Planet): boolean => {
      const pad = padPx + p.r * (1 + padRadii);
      return p.x + pad >= minX && p.x - pad <= maxX && p.y + pad >= minY && p.y - pad <= maxY;
    };
    if (field.startPlanetRadius > 0) {
      const home = { x: field.startPlanetX, y: field.startPlanetY, r: field.startPlanetRadius, id: START_PLANET_ID, look: 3 };
      if (inBox(home)) pushRock(out, home);
    }
    const cells = (size: number, reach: number, each: (cx: number, cy: number) => void): void => {
      const cx0 = Math.floor((minX - reach) / size);
      const cx1 = Math.floor((maxX + reach) / size);
      const cy0 = Math.floor((minY - reach) / size);
      const cy1 = Math.floor((maxY + reach) / size);
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 200000) return;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) each(cx, cy);
    };
    for (let ring = 0; ring < 3; ring++) {
      const size = cellSize(ring);
      cells(size, padPx + groupReach(ring) * (1 + padRadii), (cx, cy) => {
        if (!cellMayHold(ring, cx, cy, size)) return;
        for (const p of cellPlanets(seed, field, ring, cx, cy)) if (inBox(p)) pushRock(out, p);
      });
    }
    if (ROCKS[c.rocks] > 0) {
      cells(rockCell(), padPx + FIELD_REACH * (1 + padRadii), (cx, cy) => {
        for (const p of cellRocks(seed, field, cx, cy)) if (inBox(p)) pushRock(out, p);
      });
    }
    return out;
  }
}
