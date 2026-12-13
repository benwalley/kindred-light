import type { Tuning } from '../config/tuning';
import { hashName, RngStream } from './rng';
import { len } from './vec';

/**
 * Planets (PH1.10, DEC-0044): the test field, the pull, and touching a surface.
 *
 * **The field** is made tile by tile from the world seed (the seeded `field` stream, SIM-06),
 * as in mockup UI-003 rev 2: each `field.tileSize` tile has a planet by `field.firstChance` and
 * a second by `field.secondChance`, `field.minRadius` plus up to `field.radiusRange` wide
 * (small ones commoner), centred in the middle 60% of the tile. None comes within
 * `field.clearStart` (plus its radius) of where the flock starts, and a warm planet sits near
 * the start (`field.startPlanet*`, where home goes in PH4.4). Nothing about planets is saved:
 * the same seed and tuning always give the same field. PH4.2 replaces this with chunks.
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
  /** How it looks: 0 to 2 a hue (`ROCK_HUES`), 3 the warm start planet. */
  look: Uint8Array;
  count: number;
}

/** Looks a planet can have: three cool hues, and the warm start planet (UI-003). */
export const ROCK_HUES = 3;
export const START_PLANET_LOOK = 3;
/** The start planet's ID; tile planets' IDs come from their tile. */
export const START_PLANET_ID = 0xfffffffe;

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

/**
 * A reusable gatherer: `gather` fills `out` with every planet whose disc, widened by
 * `padPx` + `padRadii` × its radius, overlaps the box from (`minX`, `minY`) to (`maxX`, `maxY`).
 * Allocates nothing once `out` is big enough.
 */
export class RockField {
  private readonly rng = new RngStream();
  /** A tile's planets while it is being made, to keep them apart. */
  private readonly tileX = new Float64Array(PER_TILE);
  private readonly tileY = new Float64Array(PER_TILE);
  private readonly tileR = new Float64Array(PER_TILE);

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
    const size = field.tileSize;
    if (!(size > 0) || !(field.firstChance > 0 || field.secondChance > 0)) return out;
    const largest = field.minRadius + field.radiusRange;
    const reach = padPx + largest * (1 + padRadii);
    const tx0 = Math.floor((minX - reach) / size);
    const tx1 = Math.floor((maxX + reach) / size);
    const ty0 = Math.floor((minY - reach) / size);
    const ty1 = Math.floor((maxY + reach) / size);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES) return out;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        this.tile(seed, field, tx, ty, minX, minY, maxX, maxY, padPx, padRadii, out);
      }
    }
    return out;
  }

  /** Makes tile (`tx`, `ty`)'s planets and keeps those near the box. */
  private tile(
    seed: number,
    field: Tuning['field'],
    tx: number,
    ty: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    padPx: number,
    padRadii: number,
    out: RockList,
  ): void {
    const rng = this.rng.reset(seed, FIELD_STREAM, tx, ty);
    const size = field.tileSize;
    // Every draw is made whether or not a planet is kept, so tuning one rule never moves
    // the others' planets.
    const first = rng.next() < field.firstChance;
    const second = rng.next() < field.secondChance;
    const wanted = (first ? 1 : 0) + (second ? 1 : 0);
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
      let apart = true;
      for (let j = 0; j < made; j++) {
        const gap = (this.tileR[j] ?? 0) + r + field.gap;
        if (closer(x, y, this.tileX[j] ?? 0, this.tileY[j] ?? 0, gap)) apart = false;
      }
      if (!apart) continue;
      this.tileX[made] = x;
      this.tileY[made] = y;
      this.tileR[made] = r;
      made++;
      const pad = padPx + r * (1 + padRadii);
      if (x + pad < minX || x - pad > maxX || y + pad < minY || y - pad > maxY) continue;
      const id = (((tx & 0x3fff) << 18) | ((ty & 0x3fff) << 4) | k) >>> 0;
      push(out, x, y, r, id, Math.min(ROCK_HUES - 1, Math.floor(hue * ROCK_HUES)));
    }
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
