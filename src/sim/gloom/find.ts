import type { Tuning } from '../../config/tuning';
import { createRockList, RockField } from '../rocks';
import { HeldChoice, type Gloom } from '../state';
import { len } from '../vec';
import { createGloomSite, shadesAt, siteNow } from './sites';
import { heldLit } from './status';

/**
 * Gloom planets by place (PH5.2): the planets near a box from the seeded field (rocks.ts), each
 * asked whether the Gloom holds it (sites.ts), with the shades it holds now. The sim, its queries
 * and the renderer each keep their own finder. How it scales: the planets near the box, a few
 * numbers each; nothing kept between calls but the field's own fixed cache (DEC-0079).
 */

/** Gloom planets near somewhere, as arrays. Reused: `count` says how many are in use. */
export interface GloomList {
  count: number;
  id: Uint32Array;
  x: Float64Array;
  y: Float64Array;
  r: Float64Array;
  /** Its ring, 0 for the first. */
  ring: Uint8Array;
  /** The shades it holds now, and the most it holds. */
  shades: Uint16Array;
  limit: Uint16Array;
  /** Each shade's light, as a spark's. */
  light: Float32Array;
  /** The Held it keeps (none once taken, PH5.4). */
  held: Uint16Array;
  /** 1 once freed (PH5.4, GLM-33): no shades, no smoke, never fills again. */
  freed: Uint8Array;
  /** How bright its Held are now, 0 to 1 (GLM-41). */
  lit: Float32Array;
}

export function createGloomList(capacity = 16): GloomList {
  return {
    count: 0,
    id: new Uint32Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    r: new Float64Array(capacity),
    ring: new Uint8Array(capacity),
    shades: new Uint16Array(capacity),
    limit: new Uint16Array(capacity),
    light: new Float32Array(capacity),
    held: new Uint16Array(capacity),
    freed: new Uint8Array(capacity),
    lit: new Float32Array(capacity),
  };
}

function grow(list: GloomList): void {
  const n = list.id.length * 2;
  const id = new Uint32Array(n);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const r = new Float64Array(n);
  const ring = new Uint8Array(n);
  const shades = new Uint16Array(n);
  const limit = new Uint16Array(n);
  const light = new Float32Array(n);
  const held = new Uint16Array(n);
  const freed = new Uint8Array(n);
  const lit = new Float32Array(n);
  id.set(list.id);
  x.set(list.x);
  y.set(list.y);
  r.set(list.r);
  ring.set(list.ring);
  shades.set(list.shades);
  limit.set(list.limit);
  light.set(list.light);
  held.set(list.held);
  freed.set(list.freed);
  lit.set(list.lit);
  Object.assign(list, { id, x, y, r, ring, shades, limit, light, held, freed, lit });
}

/** The first box `nearest` looks in, screens each way; it doubles until `reach`. */
const FIRST_LOOK = 3;

export class GloomFinder {
  private readonly field = new RockField();
  private readonly rocks = createRockList(64);
  private readonly site = createGloomSite();

  /**
   * The Gloom planets whose disc, widened by `pad` px, overlaps the box, written into `out` with
   * the shades each holds at `tick`. Allocates only to grow `out`.
   */
  inBox(
    seed: number,
    tuning: Tuning,
    gloom: Readonly<Gloom>,
    tick: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    pad: number,
    out: GloomList,
  ): GloomList {
    out.count = 0;
    const rocks = this.field.gather(seed, tuning.field, minX, minY, maxX, maxY, pad, 0, this.rocks);
    for (let k = 0; k < rocks.count; k++) {
      const id = rocks.id[k] ?? 0;
      const x = rocks.x[k] ?? 0;
      const y = rocks.y[k] ?? 0;
      const r = rocks.r[k] ?? 0;
      const planet = gloom.planets.get(id);
      const site = siteNow(seed, tuning, planet, id, x, y, r, rocks.look[k] ?? 0, this.site);
      if (!site.gloom) continue;
      if (out.count === out.id.length) grow(out);
      const n = out.count++;
      out.id[n] = id;
      out.x[n] = x;
      out.y[n] = y;
      out.r[n] = r;
      out.ring[n] = site.ring;
      out.limit[n] = site.limit;
      out.shades[n] = shadesAt(planet, site.limit, tick, tuning.sim.hz, tuning.gloom.refill);
      out.light[n] = site.light;
      out.freed[n] = planet?.freed ? 1 : 0;
      out.held[n] = planet?.choice === HeldChoice.taken ? 0 : site.held;
      out.lit[n] = heldLit(planet, tick, tuning);
    }
    return out;
  }

  /**
   * The Gloom planet (not freed) nearest (`x`, `y`), surface to point, within `reach` px, written into `out`
   * as its only entry; `out.count` is 0 if there is none. Looks in a small box first, then
   * doubles it, so a near one is found cheaply.
   */
  nearest(
    seed: number,
    tuning: Tuning,
    gloom: Readonly<Gloom>,
    tick: number,
    x: number,
    y: number,
    reach: number,
    out: GloomList,
  ): GloomList {
    const screen = Math.max(1, tuning.field.screen);
    for (let half = FIRST_LOOK * screen; ; half *= 2) {
      const h = Math.min(half, reach);
      this.inBox(seed, tuning, gloom, tick, x - h, y - h, x + h, y + h, 0, out);
      let best = -1;
      let bestD = Infinity;
      for (let k = 0; k < out.count; k++) {
        // A freed planet is the Gloom's no more (PH5.4).
        if (out.freed[k] === 1) continue;
        const d = len((out.x[k] ?? 0) - x, (out.y[k] ?? 0) - y) - (out.r[k] ?? 0);
        if (d <= reach && d < bestD) {
          bestD = d;
          best = k;
        }
      }
      // One found within the box's half width is the nearest; one in its corners may not be.
      if (best >= 0 && (bestD <= h || h >= reach)) {
        out.id[0] = out.id[best] ?? 0;
        out.x[0] = out.x[best] ?? 0;
        out.y[0] = out.y[best] ?? 0;
        out.r[0] = out.r[best] ?? 0;
        out.ring[0] = out.ring[best] ?? 0;
        out.shades[0] = out.shades[best] ?? 0;
        out.limit[0] = out.limit[best] ?? 0;
        out.light[0] = out.light[best] ?? 0;
        out.held[0] = out.held[best] ?? 0;
        out.freed[0] = 0;
        out.lit[0] = out.lit[best] ?? 0;
        out.count = 1;
        return out;
      }
      if (h >= reach) {
        out.count = 0;
        return out;
      }
    }
  }
}
