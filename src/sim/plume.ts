import type { Tuning } from '../config/tuning';
import type { Path, Plume } from './state';
import { len } from './vec';

/**
 * The plume (DEC-0054 to DEC-0056, mockup UI-004 rev 8): the `orbits` look's shape behind the
 * leader. Steering records the leader's path by distance and eases the plume's state; the
 * `orbit` steering model places each spark's orbit along the path; the `drift` flocking model
 * calms its turbulence near the plume's point. Both read the shape from here, so it is worked
 * out one way.
 */

/** Below this speed, px/s, the plume doesn't form at all (it forms fully at `orbit.formSpeed`). */
const FORM_FROM = 10;
/** Below this speed, px/s, the leader's heading is kept, not measured. */
const STILL = 3;

/** The flock's radius for this many followers, px: the orbits' scale at rest. */
export function flockRadius(orbit: Tuning['orbit'], followers: number): number {
  return orbit.radius + orbit.radiusPerSpark * Math.sqrt(followers + 1);
}

/**
 * Records where the leader will be after this step on its path, a point every
 * `orbit.pathStep` px (so the path keeps its spacing at any speed), and eases the plume's state:
 * it forms as the leader flies faster than `FORM_FROM` up to `orbit.formSpeed`, at
 * `orbit.formRate`; its speed follows the leader's at `orbit.speedEase`; its clock runs at
 * `orbit.pace`. Allocates nothing.
 */
export function advancePlume(
  path: Path,
  plume: Plume,
  x: number,
  y: number,
  vx: number,
  vy: number,
  tuning: Tuning,
  dt: number,
): void {
  const o = tuning.orbit;
  const step = o.pathStep;
  const size = path.x.length;
  let lx = path.x[path.head] ?? 0;
  let ly = path.y[path.head] ?? 0;
  let dx = x - lx;
  let dy = y - ly;
  let d = len(dx, dy);
  // A jump far beyond the ring (a new world, a teleport) restarts the path where the leader is.
  if (d > step * size) {
    path.x.fill(x);
    path.y.fill(y);
    d = 0;
  }
  while (d >= step) {
    lx += (dx / d) * step;
    ly += (dy / d) * step;
    path.head = (path.head + 1) % size;
    path.x[path.head] = lx;
    path.y[path.head] = ly;
    dx = x - lx;
    dy = y - ly;
    d = len(dx, dy);
  }
  const speed = len(vx, vy);
  if (speed > STILL) {
    plume.headX = vx / speed;
    plume.headY = vy / speed;
  }
  const range = Math.max(1, o.formSpeed - FORM_FROM);
  const wantForm = Math.min(1, Math.max(0, (speed - FORM_FROM) / range));
  plume.form += (wantForm - plume.form) * Math.min(1, dt * o.formRate);
  plume.speed += (speed - plume.speed) * Math.min(1, dt * o.speedEase);
  plume.clock += dt * o.pace;
}

/** The plume's shape this step, px (written into `out`, so nothing is allocated). */
export interface PlumeShape {
  /** Where the point starts, behind the leader along the path. */
  gap: number;
  /** How long the plume is behind its point. */
  length: number;
  /** No spark comes closer than this behind the leader, flying steadily. */
  front: number;
}

/**
 * The plume's gap, length and no-pass line for its state (DEC-0054, DEC-0055): the length
 * grows with the eased speed towards `orbit.tail` × the radius (63% of it at
 * `orbit.tailSpeed`), so a faster flight has a longer tail that never gets too long. All of it
 * fades with the plume's form, so at rest the orbits gather round the leader.
 */
export function plumeShape(
  plume: Readonly<Plume>,
  orbit: Tuning['orbit'],
  radius: number,
  out: PlumeShape,
): PlumeShape {
  const s = plume.speed;
  const form = plume.form;
  out.gap = (orbit.gap + orbit.gapPerSpeed * s) * form;
  out.length = radius * orbit.tail * (1 - Math.exp(-s / Math.max(1, orbit.tailSpeed))) * form;
  out.front = orbit.front + orbit.frontPerSpeed * s;
  return out;
}

/** A point on the path and the path's direction there (written into `out`). */
export interface PathPoint {
  x: number;
  y: number;
  /** Unit direction of travel at the point. */
  tx: number;
  ty: number;
}

/**
 * The point `distance` px back along the leader's path from (`fromX`, `fromY`), where the
 * leader is, with the path's direction of travel there; along the leader's heading where the
 * path is too short to tell. Allocates nothing.
 */
export function pathPoint(
  path: Readonly<Path>,
  fromX: number,
  fromY: number,
  headX: number,
  headY: number,
  distance: number,
  step: number,
  out: PathPoint,
): PathPoint {
  const size = path.x.length;
  const hx = path.x[path.head] ?? 0;
  const hy = path.y[path.head] ?? 0;
  const first = len(fromX - hx, fromY - hy);
  out.tx = headX;
  out.ty = headY;
  if (distance <= first || first > step * 2) {
    // Between the leader and the newest point (or the path hasn't caught up yet).
    const f = first > 0 ? Math.min(1, distance / first) : 0;
    out.x = fromX + (hx - fromX) * f;
    out.y = fromY + (hy - fromY) * f;
    return out;
  }
  let f = (distance - first) / step;
  if (f > size - 4) f = size - 4;
  const i0 = f | 0;
  const fr = f - i0;
  const a = (path.head - i0 + size) % size;
  const b = (a - 1 + size) % size;
  const ax = path.x[a] ?? 0;
  const ay = path.y[a] ?? 0;
  out.x = ax + ((path.x[b] ?? 0) - ax) * fr;
  out.y = ay + ((path.y[b] ?? 0) - ay) * fr;
  if (i0 >= 2) {
    const c = (a + 2) % size;
    const e = (a - 3 + size) % size;
    const tx = (path.x[c] ?? 0) - (path.x[e] ?? 0);
    const ty = (path.y[c] ?? 0) - (path.y[e] ?? 0);
    const m = len(tx, ty);
    if (m > 0.01) {
      out.tx = tx / m;
      out.ty = ty / m;
    }
  }
  return out;
}
