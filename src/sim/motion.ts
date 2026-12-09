/**
 * The movement rules shared by the systems and the heading line (UI-003): the heading line
 * runs these same functions on a copy, at the same step length, so it shows exactly where the
 * leader will coast. Change movement here and both follow.
 *
 * Each function works on plain numbers or one entry of the spark arrays and allocates nothing
 * (SIM-05).
 */

/** A 2D vector to write into, so callers can reuse one. */
export interface Vec {
  x: number;
  y: number;
}

/** What the leader's flying needs from `tuning.lead` (CTL-14). */
export interface LeadSettings {
  /** Push from a full-length swipe, px/s. */
  readonly thrust: number;
  /** The leader's top speed, px/s. */
  readonly topSpeed: number;
  /** Friction while coasting, per second: 0, there is none in space (DEC-0040). */
  readonly drag: number;
}

/**
 * The leader's steering in Lead for one step (CTL-14), as an acceleration written into `out`.
 *
 * This step's pushes `(pushX, pushY)` (strength × direction, summed) add `lead.thrust` each
 * to the velocity `(vx, vy)`; the leader then coasts, slowed only by `lead.drag` (0: there is
 * no friction in space, DEC-0040), and is held to `lead.topSpeed`. The acceleration is whatever takes the velocity there in one step of `dt`,
 * so Integrate, which owns velocity, makes the change (MOD-02). Ported from UI-003 rev 2.
 */
export function leadSteer(
  vx: number,
  vy: number,
  pushX: number,
  pushY: number,
  lead: LeadSettings,
  dt: number,
  out: Vec,
): Vec {
  const keep = Math.max(0, 1 - lead.drag * dt);
  let nx = (vx + pushX * lead.thrust) * keep;
  let ny = (vy + pushY * lead.thrust) * keep;
  const speed = Math.hypot(nx, ny);
  if (speed > lead.topSpeed && speed > 0) {
    const scale = lead.topSpeed / speed;
    nx *= scale;
    ny *= scale;
  }
  out.x = (nx - vx) / dt;
  out.y = (ny - vy) / dt;
  return out;
}

/**
 * One step of movement for spark `i`: acceleration `(ax, ay)` changes its velocity, the speed
 * is capped at `maxSpeed` (`flock.maxSpeed`), then it moves (semi-implicit Euler, as in the
 * approved mockups).
 */
export function moveSpark(
  posX: Float32Array,
  posY: Float32Array,
  velX: Float32Array,
  velY: Float32Array,
  i: number,
  ax: number,
  ay: number,
  maxSpeed: number,
  dt: number,
): void {
  let vx = (velX[i] ?? 0) + ax * dt;
  let vy = (velY[i] ?? 0) + ay * dt;
  const speed = Math.hypot(vx, vy);
  if (speed > maxSpeed && speed > 0) {
    const scale = maxSpeed / speed;
    vx *= scale;
    vy *= scale;
  }
  velX[i] = vx;
  velY[i] = vy;
  posX[i] = (posX[i] ?? 0) + vx * dt;
  posY[i] = (posY[i] ?? 0) + vy * dt;
}
