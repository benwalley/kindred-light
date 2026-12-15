import type { AvoidanceModel } from '../../src/sim/avoidance/model';
import type { RockList } from '../../src/sim/rocks';

/** Mockup switches: which way sparks get round planets. */
export const FLOW = {
  mode: 'flow' as 'now' | 'flow',
  /** Flow: how far out the bend starts, px beyond the clearance, plus seconds of speed. */
  band: 20,
  bandTime: 0.35,
  /** How fast a spark turns its velocity to the flow, per second. */
  response: 6,
  /** Planet orbit points inside the clearance are spread over this band, px. */
  bulge: 40,
  /** Also aim the flock's places round planets in the way, as the game does now. */
  route: true,
};

export interface V {
  x: number;
  y: number;
}

/**
 * Water round a rock: bends the velocity (`vx`, `vy`) at (`x`, `y`) so it no longer goes into any
 * planet within reach, keeping its speed. Far out it is untouched; at the clearance it runs
 * along the surface; inside it, it tilts outwards. Returns false if nothing changed.
 */
export function flowRound(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rocks: Readonly<RockList>,
  clearance: number,
  out: V,
): boolean {
  const speed = Math.sqrt(vx * vx + vy * vy);
  out.x = vx;
  out.y = vy;
  if (speed < 1e-3) return false;
  let wx = vx;
  let wy = vy;
  let bent = false;
  const band = FLOW.band + speed * FLOW.bandTime;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + clearance;
    const dx = x - (rocks.x[k] ?? 0);
    const dy = y - (rocks.y[k] ?? 0);
    const reach = R + band;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= reach || d === 0) continue;
    const nx = dx / d;
    const ny = dy / d;
    const s = Math.sqrt(wx * wx + wy * wy) || speed;
    const inward = wx * nx + wy * ny;
    // 0 at the edge of the band, 1 at the clearance, smooth in between.
    let w = d <= R ? 1 : 1 - (d - R) / band;
    w = w * w * (3 - 2 * w);
    if (inward < 0) {
      // Take away that share of the part into the planet; what is left runs along it.
      let tx = wx - inward * nx;
      let ty = wy - inward * ny;
      const tl = Math.sqrt(tx * tx + ty * ty);
      if (tl < 0.05 * s) {
        // Dead on: pick a side by where it is, so a head-on stream divides.
        const side = (Math.floor(x * 0.37 + y * 0.61) & 1) === 0 ? 1 : -1;
        tx = -ny * side * s;
        ty = nx * side * s;
      } else {
        tx *= s / tl;
        ty *= s / tl;
      }
      wx += (tx - wx) * w;
      wy += (ty - wy) * w;
      bent = true;
    }
    if (d < R) {
      // Inside the clearance: lean outwards, harder the deeper.
      const deep = Math.min(1, (R - d) / Math.max(1, clearance));
      wx += nx * s * deep;
      wy += ny * s * deep;
      bent = true;
    }
    if (bent) {
      const m = Math.sqrt(wx * wx + wy * wy);
      if (m > 0) {
        wx *= s / m;
        wy *= s / m;
      }
    }
  }
  out.x = wx;
  out.y = wy;
  return bent;
}

export function bend(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rocks: Readonly<RockList>,
  clearance: number,
  out: V,
): boolean {
  return flowRound(x, y, vx, vy, rocks, clearance, out);
}

/** Spreads a point that lies within `gap` of a planet over a band beyond it, instead of onto the rim. */
export function bulge(x: number, y: number, rocks: Readonly<RockList>, gap: number, out: V): void {
  out.x = x;
  out.y = y;
  for (let k = 0; k < rocks.count; k++) {
    const R = (rocks.r[k] ?? 0) + gap;
    const B = FLOW.bulge;
    const cx = rocks.x[k] ?? 0;
    const cy = rocks.y[k] ?? 0;
    const dx = out.x - cx;
    const dy = out.y - cy;
    const reach = R + B;
    if (dx >= reach || dx <= -reach || dy >= reach || dy <= -reach) continue;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= reach) continue;
    const nx = d > 0 ? dx / d : 0;
    const ny = d > 0 ? dy / d : -1;
    const d2 = R + (d / reach) * B;
    out.x = cx + nx * d2;
    out.y = cy + ny * d2;
  }
}

const tmp: V = { x: 0, y: 0 };
/** Avoidance as a turn of the velocity towards the flow (no braking). */
export const flowAvoidance: AvoidanceModel = {
  id: 'flow',
  steer(x, y, vx, vy, rocks, avoid, out) {
    out.x = 0;
    out.y = 0;
    const speed = Math.sqrt(vx * vx + vy * vy);
    if (!(speed >= avoid.minSpeed)) return out;
    if (!bend(x, y, vx, vy, rocks, avoid.clearance, tmp)) return out;
    let ax = (tmp.x - vx) * FLOW.response;
    let ay = (tmp.y - vy) * FLOW.response;
    const a = Math.sqrt(ax * ax + ay * ay);
    if (a > avoid.agility) {
      ax *= avoid.agility / a;
      ay *= avoid.agility / a;
    }
    out.x = ax;
    out.y = ay;
    return out;
  },
};
