/**
 * The movement rules shared by the systems and the preview (FLK-50, CTL-04): the preview runs
 * these same functions on a copy, at the same step length, so it shows exactly what the
 * systems will do. Change movement here and both follow.
 *
 * Each function works on one entry of the spark arrays and allocates nothing (SIM-05).
 */

/** A 2D vector to write into, so callers can reuse one. */
export interface Vec {
  x: number;
  y: number;
}

/**
 * The gravity a swipe asks for (CTL-03): `strength` (0 to 1) of `full`, pointing along
 * `angle` (radians, 0 = right, π/2 = down). A strength of 0 is a float.
 */
export function swipeGravity(angle: number, strength: number, full: number, out: Vec): Vec {
  const s = Math.min(1, Math.max(0, strength)) * full;
  out.x = s === 0 ? 0 : Math.cos(angle) * s;
  out.y = s === 0 ? 0 : Math.sin(angle) * s;
  return out;
}

/**
 * Turns spark `i`'s own pull toward `(toX, toY)` for one step (FLK-43). `rate` is per second
 * (`grab.pullRate` × how strongly the spark is held); at `rate × dt >= 1` the pull changes at
 * once.
 */
export function turnPull(
  gravX: Float32Array,
  gravY: Float32Array,
  i: number,
  toX: number,
  toY: number,
  rate: number,
  dt: number,
): void {
  const k = Math.min(1, Math.max(0, rate * dt));
  const gx = gravX[i] ?? 0;
  const gy = gravY[i] ?? 0;
  gravX[i] = gx + (toX - gx) * k;
  gravY[i] = gy + (toY - gy) * k;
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
