import type { Tuning } from '../config/tuning';
import { hashName, RngStream } from './rng';
import { RingsField } from './rings-field';
import { len } from './vec';

/**
 * Planets (PH1.10, DEC-0044): the test field, the pull, and touching a surface.
 *
 * **The field** is made tile by tile from the world seed (the seeded `field` stream, SIM-06),
 * as in mockup UI-003 rev 2: each `field.tileSize` tile has a planet by `field.firstChance` and
 * a second by `field.secondChance`, `field.minRadius` plus up to `field.radiusRange` wide
 * (small ones commoner), centred in the middle 60% of the tile. None comes within
 * `field.clearStart` (plus its radius) of where the flock starts, and a warm planet sits near
 * the start (`field.startPlanet*`, where home goes in PH4.4). The hearth (`field.hearth*`,
 * PH2.4, DEC-0095) sits about 1,500 px away; tile planets keep `field.startPlanetGap` clear of
 * both. Nothing about planets is saved:
 * the same seed and tuning always give the same field.
 *
 * **The rings** (PH4.2, DEC-0111): with `field.layout` 1, the game's default, the planets and rock
 * fields come from `RingsField` (rings-field.ts) instead of the tiles; the start planet and the
 * hearth stay until PH4.4. Layout 0 keeps the test field, for tests that were written for it.
 *
 * Code that needs planets gathers the ones near a box into a `RockList`, a reused structure of
 * arrays, so nothing allocates once it is big enough (SIM-05). The functions below work on one
 * spark at a time, so the systems and the heading line share them (motion.ts).
 */

/** Planets near somewhere, as arrays. Reused: `count` says how many are in use. */
export interface RockList {
  x: Float64Array;
  y: Float64Array;
  r: Float64Array;
  /** Stable ID (from its tile), for events. */
  id: Uint32Array;
  /**
   * How it looks: 0 to 2 a test-field hue (`ROCK_HUES`), 3 the warm start planet, 4 the hearth,
   * then the rings' hues and the rocks of rock fields (rings-field.ts).
   */
  look: Uint8Array;
  count: number;
}

/** Looks a planet can have: three cool hues, the warm start planet (UI-003) and the hearth (UI-013). */
export const ROCK_HUES = 3;
export const START_PLANET_LOOK = 3;
export const HEARTH_LOOK = 4;
/** The start planet's and the hearth's IDs; tile planets' IDs come from their tile. */
export const START_PLANET_ID = 0xfffffffe;
export const HEARTH_ID = 0xfffffffd;

/** A list with no planets, for a group slot with none (read-only: never write to it). */
export const NO_ROCKS: Readonly<RockList> = createRockList(0);

export function createRockList(capacity = 16): RockList {
  return {
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    r: new Float64Array(capacity),
    id: new Uint32Array(capacity),
    look: new Uint8Array(capacity),
    count: 0,
  };
}

function push(list: RockList, x: number, y: number, r: number, id: number, look: number): void {
  if (list.count === list.x.length) grow(list);
  const i = list.count++;
  list.x[i] = x;
  list.y[i] = y;
  list.r[i] = r;
  list.id[i] = id;
  list.look[i] = look;
}

function grow(list: RockList): void {
  const n = list.x.length * 2;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const r = new Float64Array(n);
  const id = new Uint32Array(n);
  const look = new Uint8Array(n);
  x.set(list.x);
  y.set(list.y);
  r.set(list.r);
  id.set(list.id);
  look.set(list.look);
  list.x = x;
  list.y = y;
  list.r = r;
  list.id = id;
  list.look = look;
}

const FIELD_STREAM = hashName('field');
/** Planets sit in the middle of their tile: from this share of it to 1 minus this (UI-003). */
const TILE_INSET = 0.2;
/** At most this many planets in a tile (UI-003). */
const PER_TILE = 2;
/** Tiles a gather may scan, so a stray far from the flock can't make a step crawl. */
const MAX_TILES = 4096;
/** Tiles the field remembers (a power of two): made once, then reused until pushed out (DEC-0077). */
const CACHED_TILES = 4096;
/**
 * The field tuning planets come from: a change to any of them remakes every tile and cell. The
 * mote field uses it too, as motes keep off planets.
 */
export const PLANET_KEYS = [
  'layout',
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
  'screen',
  'band',
  'homeClear',
  'spacing',
  'outerSpacing',
  'planetChance',
  'cellInset',
  'ring1MinRadius',
  'ring1RadiusRange',
  'ring2MinRadius',
  'ring2RadiusRange',
  'ring3MinRadius',
  'ring3RadiusRange',
  'groupChance',
  'groupPairChance',
  'companionSize',
  'companionSizeRange',
  'companionGap',
  'companionGapRange',
  'outerGap',
  'rockFieldChance',
  'rockFieldRadius',
  'rockFieldRadiusRange',
  'rockFieldMinRocks',
  'rockFieldRocksRange',
  'rockMinRadius',
  'rockRadiusRange',
  'rockGrowRing2',
  'rockGrowRing3',
  'rockGap',
  'rockFieldClear',
] as const satisfies readonly (keyof Tuning['field'])[];

/**
 * A reusable gatherer: `gather` fills `out` with every planet whose disc, widened by
 * `padPx` + `padRadii` × its radius, overlaps the box from (`minX`, `minY`) to (`maxX`, `maxY`).
 * Allocates nothing once `out` is big enough.
 *
 * Each tile's planets are made once and remembered (DEC-0077), so many small gathers a step,
 * one per patch of sparks, cost little more than one: a tile depends only on the seed and the
 * field tuning, so remembering it never changes what a gather returns.
 */
export class RockField {
  private readonly rng = new RngStream();
  /** Which tile each cache slot holds, and whether it holds one. */
  private readonly cacheTx = new Int32Array(CACHED_TILES);
  private readonly cacheTy = new Int32Array(CACHED_TILES);
  private readonly cacheFull = new Uint8Array(CACHED_TILES);
  /** How many planets the tile has (0 to `PER_TILE`), and each one's numbers. */
  private readonly cacheCount = new Uint8Array(CACHED_TILES);
  private readonly cacheX = new Float64Array(CACHED_TILES * PER_TILE);
  private readonly cacheY = new Float64Array(CACHED_TILES * PER_TILE);
  private readonly cacheR = new Float64Array(CACHED_TILES * PER_TILE);
  private readonly cacheId = new Uint32Array(CACHED_TILES * PER_TILE);
  private readonly cacheLook = new Uint8Array(CACHED_TILES * PER_TILE);
  /** The seed and field tuning the cache was made with (NaN until the first gather). */
  private cacheSeed = NaN;
  private readonly cacheField = new Float64Array(PLANET_KEYS.length).fill(NaN);
  /** The rings' planets and rock fields (layout 1). */
  private readonly rings = new RingsField();
  /** Where the rings' gather puts what it finds: the list being filled. */
  private out: RockList = NO_ROCKS as RockList;
  private readonly pushOut = (x: number, y: number, r: number, id: number, look: number): void =>
    push(this.out, x, y, r, id, look);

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
    const startR = field.startPlanetRadius;
    if (startR > 0) {
      const pad = padPx + startR * (1 + padRadii);
      const sx = field.startPlanetX;
      const sy = field.startPlanetY;
      if (sx + pad >= minX && sx - pad <= maxX && sy + pad >= minY && sy - pad <= maxY) {
        push(out, sx, sy, startR, START_PLANET_ID, START_PLANET_LOOK);
      }
    }
    const hearthR = field.hearthRadius;
    if (hearthR > 0) {
      const pad = padPx + hearthR * (1 + padRadii);
      const hx = field.hearthX;
      const hy = field.hearthY;
      if (hx + pad >= minX && hx - pad <= maxX && hy + pad >= minY && hy - pad <= maxY) {
        push(out, hx, hy, hearthR, HEARTH_ID, HEARTH_LOOK);
      }
    }
    if (field.layout >= 1) {
      this.checkCache(seed, field);
      this.out = out;
      this.rings.gather(seed, field, minX, minY, maxX, maxY, padPx, padRadii, this.pushOut);
      this.out = NO_ROCKS as RockList;
      return out;
    }
    const size = field.tileSize;
    if (!(size > 0) || !(field.firstChance > 0 || field.secondChance > 0)) return out;
    this.checkCache(seed, field);
    const largest = field.minRadius + field.radiusRange;
    const reach = padPx + largest * (1 + padRadii);
    const tx0 = Math.floor((minX - reach) / size);
    const tx1 = Math.floor((maxX + reach) / size);
    const ty0 = Math.floor((minY - reach) / size);
    const ty1 = Math.floor((maxY + reach) / size);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES) return out;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const slot = this.tile(seed, field, tx, ty);
        const count = this.cacheCount[slot] ?? 0;
        for (let k = 0; k < count; k++) {
          const c = slot * PER_TILE + k;
          const x = this.cacheX[c] ?? 0;
          const y = this.cacheY[c] ?? 0;
          const r = this.cacheR[c] ?? 0;
          const pad = padPx + r * (1 + padRadii);
          if (x + pad < minX || x - pad > maxX || y + pad < minY || y - pad > maxY) continue;
          push(out, x, y, r, this.cacheId[c] ?? 0, this.cacheLook[c] ?? 0);
        }
      }
    }
    return out;
  }

  /** Forgets every tile when the seed or the field tuning changed (the debug panel can). */
  private checkCache(seed: number, field: Tuning['field']): void {
    let same = seed === this.cacheSeed;
    for (let k = 0; k < PLANET_KEYS.length; k++) {
      const v = field[PLANET_KEYS[k] ?? 'tileSize'];
      if (v !== this.cacheField[k]) {
        this.cacheField[k] = v;
        same = false;
      }
    }
    if (same) return;
    this.cacheSeed = seed;
    this.cacheFull.fill(0);
    this.rings.forget();
  }

  /** The cache slot holding tile (`tx`, `ty`)'s planets, made now if it isn't there. */
  private tile(seed: number, field: Tuning['field'], tx: number, ty: number): number {
    const slot =
      ((Math.imul(tx, 0x9e3779b1) ^ Math.imul(ty, 0x85ebca77)) >>> 0) & (CACHED_TILES - 1);
    if (this.cacheFull[slot] === 1 && this.cacheTx[slot] === tx && this.cacheTy[slot] === ty) {
      return slot;
    }
    this.cacheFull[slot] = 1;
    this.cacheTx[slot] = tx;
    this.cacheTy[slot] = ty;
    const rng = this.rng.reset(seed, FIELD_STREAM, tx, ty);
    const size = field.tileSize;
    // Every draw is made whether or not a planet is kept, so tuning one rule never moves
    // the others' planets.
    const first = rng.next() < field.firstChance;
    const second = rng.next() < field.secondChance;
    const wanted = (first ? 1 : 0) + (second ? 1 : 0);
    const base = slot * PER_TILE;
    let made = 0;
    for (let k = 0; k < PER_TILE; k++) {
      const a = rng.next();
      const b = rng.next();
      const r = field.minRadius + a * b * field.radiusRange;
      const x = (tx + TILE_INSET + (1 - 2 * TILE_INSET) * rng.next()) * size;
      const y = (ty + TILE_INSET + (1 - 2 * TILE_INSET) * rng.next()) * size;
      const hue = rng.next();
      if (k >= wanted) continue;
      // Squared distances only: the field must come out the same on every engine (SIM-03).
      if (closer(x, y, 0, 0, field.clearStart + r)) continue;
      const startR = field.startPlanetRadius;
      const startGap = startR + r + field.startPlanetGap;
      if (startR > 0 && closer(x, y, field.startPlanetX, field.startPlanetY, startGap)) continue;
      const hearthR = field.hearthRadius;
      const hearthGap = hearthR + r + field.startPlanetGap;
      if (hearthR > 0 && closer(x, y, field.hearthX, field.hearthY, hearthGap)) continue;
      let apart = true;
      for (let j = 0; j < made; j++) {
        const gap = (this.cacheR[base + j] ?? 0) + r + field.gap;
        if (closer(x, y, this.cacheX[base + j] ?? 0, this.cacheY[base + j] ?? 0, gap)) {
          apart = false;
        }
      }
      if (!apart) continue;
      const c = base + made;
      this.cacheX[c] = x;
      this.cacheY[c] = y;
      this.cacheR[c] = r;
      this.cacheId[c] = (((tx & 0x3fff) << 18) | ((ty & 0x3fff) << 4) | k) >>> 0;
      this.cacheLook[c] = Math.min(ROCK_HUES - 1, Math.floor(hue * ROCK_HUES));
      made++;
    }
    this.cacheCount[slot] = made;
    return slot;
  }
}

/** Whether (`x`, `y`) is closer than `d` to (`cx`, `cy`), without a square root. */
function closer(x: number, y: number, cx: number, cy: number, d: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < d * d;
}

/**
 * Rock pull on a spark at (`x`, `y`) (WLD-40, WLD-41), as an acceleration written into `out`:
 * towards each planet's centre, `rock.pull` × `rock.pullScale` × (r / `rock.pullRadius`) to
 * the `rock.pullSizeExponent` at the surface, falling off with the square of distance and
 * fading linearly from the surface to nothing at `rock.pullRange` radii (UI-003 rev 2). Inside
 * a planet there is none (collisions put sparks back outside).
 */
export function rockPull(
  x: number,
  y: number,
  rocks: Readonly<RockList>,
  rock: Tuning['rock'],
  out: { x: number; y: number },
): void {
  let ax = 0;
  let ay = 0;
  const strength = rock.pull * rock.pullScale;
  const fadeRadii = rock.pullRange - 1;
  if (strength > 0 && fadeRadii > 0) {
    for (let k = 0; k < rocks.count; k++) {
      const r = rocks.r[k] ?? 0;
      const dx = (rocks.x[k] ?? 0) - x;
      const dy = (rocks.y[k] ?? 0) - y;
      const range = r * rock.pullRange;
      if (dx > range || dx < -range || dy > range || dy < -range) continue;
      const d = len(dx, dy);
      if (d <= r || d >= range) continue;
      const a = pullAt(r, d, rock);
      ax += (dx / d) * a;
      ay += (dy / d) * a;
    }
  }
  out.x = ax;
  out.y = ay;
}

/**
 * How hard one planet of radius `r` pulls at `d` from its centre, px/s² (WLD-40): 0 inside it
 * and from `rock.pullRange` radii out.
 */
export function pullAt(r: number, d: number, rock: Tuning['rock']): number {
  const strength = rock.pull * rock.pullScale;
  const fadeRadii = rock.pullRange - 1;
  if (!(strength > 0) || !(fadeRadii > 0) || d <= r || d >= r * rock.pullRange) return 0;
  const surface = strength * (r / rock.pullRadius) ** rock.pullSizeExponent;
  return surface * (r / d) * (r / d) * (1 - (d - r) / (fadeRadii * r));
}

/**
 * Seconds until a spark at (`x`, `y`) moving at (`vx`, `vy`) touches a planet (its surface
 * plus `margin`), going straight; 0 if it already does, Infinity if it never will. For FLK-22.
 */
export function timeToContact(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rocks: Readonly<RockList>,
  margin: number,
): number {
  let best = Infinity;
  const v2 = vx * vx + vy * vy;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + margin;
    const dx = x - (rocks.x[k] ?? 0);
    const dy = y - (rocks.y[k] ?? 0);
    const c = dx * dx + dy * dy - R * R;
    if (c <= 0) return 0;
    if (v2 === 0) continue;
    const b = dx * vx + dy * vy;
    if (b >= 0) continue;
    const disc = b * b - v2 * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / v2;
    if (t < best) best = t;
  }
  return best;
}

/** What a touch did: which planet, and how fast the spark was going into it, px/s. */
export interface Touch {
  /** Index into the rock list, or -1 when the spark touched nothing. */
  rock: number;
  speed: number;
}

/**
 * Keeps spark `i` out of every planet (UI-003 rev 2): inside a planet's surface plus
 * `rock.contactMargin`, it is put back on it; moving into it, it bounces back with
 * `rock.bounce` of that speed and keeps `rock.contactKeep` of its velocity. Writes into `touch`
 * the last planet it was moving into, with that speed, or -1. Allocates nothing.
 */
export function touchRocks(
  posX: Float32Array,
  posY: Float32Array,
  velX: Float32Array,
  velY: Float32Array,
  i: number,
  rocks: Readonly<RockList>,
  rock: Tuning['rock'],
  touch: Touch,
): Touch {
  touch.rock = -1;
  touch.speed = 0;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + rock.contactMargin;
    const cx = rocks.x[k] ?? 0;
    const cy = rocks.y[k] ?? 0;
    const dx = (posX[i] ?? 0) - cx;
    const dy = (posY[i] ?? 0) - cy;
    if (dx > R || dx < -R || dy > R || dy < -R) continue;
    const d = len(dx, dy);
    if (d >= R || d === 0) continue;
    const nx = dx / d;
    const ny = dy / d;
    posX[i] = cx + nx * R;
    posY[i] = cy + ny * R;
    const vx = velX[i] ?? 0;
    const vy = velY[i] ?? 0;
    const into = -(vx * nx + vy * ny);
    if (into <= 0) continue;
    const back = into * (1 + rock.bounce);
    velX[i] = (vx + nx * back) * rock.contactKeep;
    velY[i] = (vy + ny * back) * rock.contactKeep;
    touch.rock = k;
    touch.speed = into;
  }
  return touch;
}

/**
 * Moves the point (`x`, `y`) out of any planet in `rocks`, to `clearance` beyond its surface
 * along the line from its centre, written into `out` (DEC-0044: a send to a planet stops
 * beside it). Planets in the field never overlap, so one pass is enough.
 */
export function clearOfRocks(
  x: number,
  y: number,
  rocks: Readonly<RockList>,
  clearance: number,
  out: { x: number; y: number },
): void {
  out.x = x;
  out.y = y;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + clearance;
    const cx = rocks.x[k] ?? 0;
    const cy = rocks.y[k] ?? 0;
    const dx = out.x - cx;
    const dy = out.y - cy;
    if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
    const d = len(dx, dy);
    if (d >= R) continue;
    // From the very centre, any way out will do: go up.
    const nx = d > 0 ? dx / d : 0;
    const ny = d > 0 ? dy / d : -1;
    out.x = cx + nx * R;
    out.y = cy + ny * R;
  }
}

/**
 * Where a sent leader at (`x`, `y`) should aim to reach (`tx`, `ty`) without a planet in the
 * way (CTL-15, DEC-0044), written into `out`: the target itself when the straight line to it
 * passes every planet by `margin` or more; otherwise, past the nearest planet in the way, along
 * the tangent to a circle `margin` beyond its surface, on the side the line already leans to.
 * Already within that circle, a planet is in the way only if the target is on its side; the
 * aim then runs along the planet, tilted outwards the deeper the leader is, so it never
 * circles in. The aim is as far away as the target, so slowing on arrival still goes by the
 * real distance. Planets never overlap, so going round the first in the way, then the next,
 * gets there.
 */
export function routeAround(
  x: number,
  y: number,
  tx: number,
  ty: number,
  rocks: Readonly<RockList>,
  margin: number,
  out: { x: number; y: number },
): void {
  out.x = tx;
  out.y = ty;
  const dx = tx - x;
  const dy = ty - y;
  const dist = len(dx, dy);
  if (dist === 0) return;
  const ux = dx / dist;
  const uy = dy / dist;
  let block = -1;
  let nearest = Infinity;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + margin;
    const cx = (rocks.x[k] ?? 0) - x;
    const cy = (rocks.y[k] ?? 0) - y;
    const along = cx * ux + cy * uy;
    // Only a planet ahead can be in the way.
    if (along <= 0 || along > dist + R) continue;
    const t = Math.min(dist, along);
    const px = cx - ux * t;
    const py = cy - uy * t;
    if (px * px + py * py >= R * R) continue;
    // A target inside the circle is reached by going straight (it is clear of the surface).
    const ex = (rocks.x[k] ?? 0) - tx;
    const ey = (rocks.y[k] ?? 0) - ty;
    if (ex * ex + ey * ey < R * R) continue;
    if (along < nearest) {
      nearest = along;
      block = k;
    }
  }
  if (block < 0) return;
  const r = rocks.r[block] ?? 0;
  const R = r + margin;
  const cx = (rocks.x[block] ?? 0) - x;
  const cy = (rocks.y[block] ?? 0) - y;
  const d = len(cx, cy);
  if (d === 0) return;
  const vx = cx / d;
  const vy = cy / d;
  // The planet's centre is to this side of the line (screen convention): go round the other.
  const lean = ux * cy - uy * cx >= 0 ? -1 : 1;
  let ax: number;
  let ay: number;
  if (d > R) {
    // Turn from the centre by the tangent's angle, away from the planet.
    const s = (R / d) * lean;
    const c = Math.sqrt(1 - (R / d) * (R / d));
    ax = vx * c - vy * s;
    ay = vx * s + vy * c;
  } else {
    // Within the circle: along the planet, tilted outwards by how deep in it is.
    const deep = margin > 0 ? Math.min(1, Math.max(0, (R - d) / margin)) : 1;
    ax = -vy * lean * (1 - deep) - vx * deep;
    ay = vx * lean * (1 - deep) - vy * deep;
    const m = len(ax, ay);
    if (m === 0) return;
    ax /= m;
    ay /= m;
  }
  out.x = x + ax * dist;
  out.y = y + ay * dist;
}

/**
 * How close to planet `k`'s surface a spark may pass: `clearance`, or less in a gap between two
 * planets too narrow for twice that: then `share` of the gap, so sparks thread it down the
 * middle instead of being held out of it by both (DEC-0057). Shared by both avoidance models.
 */
export function roomAround(
  k: number,
  rocks: Readonly<RockList>,
  clearance: number,
  share: number,
): number {
  const xk = rocks.x[k] ?? 0;
  const yk = rocks.y[k] ?? 0;
  const rk = rocks.r[k] ?? 0;
  let room = clearance;
  for (let j = 0; j < rocks.count; j++) {
    if (j === k) continue;
    const dx = (rocks.x[j] ?? 0) - xk;
    const dy = (rocks.y[j] ?? 0) - yk;
    const reach = rk + (rocks.r[j] ?? 0) + clearance / share;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const gap = len(dx, dy) - rk - (rocks.r[j] ?? 0);
    room = Math.min(room, Math.max(0, gap) * share);
  }
  return room;
}

/**
 * The most any spark looks or bends beyond a planet's clearance, px, at speeds up to
 * `maxSpeed`: what code gathering planets for avoidance must pad by (Field, the heading line).
 */
export function avoidReach(avoid: Tuning['avoid'], maxSpeed: number): number {
  return Math.max(avoid.lookAhead, avoid.flowBand + avoid.flowTime * maxSpeed);
}

/**
 * Whether sparks flow round planets (`avoid.model` 1, the default, DEC-0071): avoidance bends
 * them along planets, and steering spreads their places round planets (`spreadOffRocks`) and
 * bends where they want to go (`flowRound`). With 0 they turn away and brake (UI-003).
 */
export function flowsRound(avoid: Tuning['avoid']): boolean {
  return Math.round(avoid.model) !== 0;
}

/** Between two planets, a spark keeps this share of the gap from each (DEC-0057). */
export const ROOM_SHARE = 0.4;

/**
 * Water round a rock (FLK-82, DEC-0071): bends the velocity (`vx`, `vy`) of a spark at (`x`,
 * `y`) so it no longer goes into any planet near it, keeping its speed, written into `out`.
 * Within `avoid.flowBand` plus `avoid.flowTime` of its speed beyond a planet's clearance (less
 * in a narrow gap, `roomAround`), the part of the velocity going into the planet is taken
 * away, smoothly more the closer it is, all of it at the clearance, and what is left is scaled
 * back up to the speed it had, so the spark slides along the planet without slowing. Inside
 * the clearance it also leans outwards, harder the deeper. A spark coming dead on picks a side
 * by where it is, so a stream divides. Returns how hard the most pressing planet calls for the
 * turn, above 0 to 1: how close it is times how squarely the spark heads into it, or how deep
 * inside the clearance it is; or 0, with `out` the velocity unchanged, when no planet bends it.
 */
export function flowRound(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rocks: Readonly<RockList>,
  avoid: Tuning['avoid'],
  out: { x: number; y: number },
): number {
  out.x = vx;
  out.y = vy;
  const speed = len(vx, vy);
  if (!(speed > 1e-3)) return 0;
  const band = avoid.flowBand + avoid.flowTime * speed;
  let wx = vx;
  let wy = vy;
  let near = 0;
  for (let k = 0; k < rocks.count; k++) {
    const r = rocks.r[k] ?? 0;
    const dx = x - (rocks.x[k] ?? 0);
    const dy = y - (rocks.y[k] ?? 0);
    const far = r + avoid.clearance + band;
    if (dx > far || dx < -far || dy > far || dy < -far) continue;
    const d = len(dx, dy);
    if (d >= far || d === 0) continue;
    const nx = dx / d;
    const ny = dy / d;
    const inward = wx * nx + wy * ny;
    const room = roomAround(k, rocks, avoid.clearance, ROOM_SHARE);
    const R = r + room;
    if (d >= R + band) continue;
    // 0 at the edge of the band, 1 at the clearance, smooth in between.
    const t = d <= R ? 1 : band > 0 ? 1 - (d - R) / band : 1;
    const w = t * t * (3 - 2 * t);
    const s = len(wx, wy) || speed;
    let changed = false;
    // How hard this planet calls: closeness, times how squarely it is heading in (a tenth of
    // its speed going in counts as fully), or how deep inside the clearance it is.
    let call = 0;
    if (inward < 0 && w > 0) {
      call = w * Math.min(1, (-10 * inward) / s);
      // Take away that share of the part into the planet; what is left runs along it.
      let tx = wx - inward * nx;
      let ty = wy - inward * ny;
      const tl = len(tx, ty);
      if (tl < 0.05 * s) {
        // Dead on: pick a side by where it is.
        const side = (Math.floor(x * 0.37 + y * 0.61) & 1) === 0 ? 1 : -1;
        tx = -ny * side * s;
        ty = nx * side * s;
      } else {
        tx *= s / tl;
        ty *= s / tl;
      }
      wx += (tx - wx) * w;
      wy += (ty - wy) * w;
      changed = true;
    }
    if (d < R) {
      // Inside the clearance: lean outwards, harder the deeper.
      const deep = Math.min(1, (R - d) / Math.max(1, room));
      call = Math.max(call, deep);
      wx += nx * s * deep;
      wy += ny * s * deep;
      changed = true;
    }
    if (changed) {
      const m = len(wx, wy);
      if (m > 0) {
        wx *= s / m;
        wy *= s / m;
      }
      near = Math.max(near, call, 1e-6);
    }
  }
  out.x = wx;
  out.y = wy;
  return near;
}

/**
 * Moves the point (`x`, `y`), if it lies within `gap` + `spread` of a planet's surface (or
 * inside it), out into the band from `gap` to `gap` + `spread` beyond the surface, written into
 * `out` (DEC-0071): points deeper in land nearer the inner edge, so a flock whose places fall on
 * a planet bulges round it instead of being stacked on one circle at its rim (`clearOfRocks`).
 * Planets in the field never overlap, so one pass is enough.
 */
export function spreadOffRocks(
  x: number,
  y: number,
  rocks: Readonly<RockList>,
  gap: number,
  spread: number,
  out: { x: number; y: number },
): void {
  out.x = x;
  out.y = y;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + gap;
    const reach = R + spread;
    const cx = rocks.x[k] ?? 0;
    const cy = rocks.y[k] ?? 0;
    const dx = out.x - cx;
    const dy = out.y - cy;
    if (dx >= reach || dx <= -reach || dy >= reach || dy <= -reach) continue;
    const d = len(dx, dy);
    if (d >= reach) continue;
    // From the very centre, any way out will do: go up.
    const nx = d > 0 ? dx / d : 0;
    const ny = d > 0 ? dy / d : -1;
    const to = R + (d / reach) * spread;
    out.x = cx + nx * to;
    out.y = cy + ny * to;
  }
}
