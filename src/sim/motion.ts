/**
 * The movement rules shared by the systems and the heading line (UI-003): the heading line
 * runs these same functions on a copy, at the same step length, so it shows exactly where the
 * leader will go. Change movement here and both follow.
 *
 * Each function works on plain numbers or one entry of the spark arrays and allocates nothing
 * (SIM-05).
 */

import { routeAround, type RockList } from './rocks';
import type { Order } from './state';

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
 * no friction in space, DEC-0040), and is held to `lead.topSpeed`. The acceleration is
 * whatever takes the velocity there in one step of `dt`, so Integrate, which owns velocity,
 * makes the change (MOD-02). Ported from UI-003 rev 2.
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

/** What the leader's travel in Send needs from `tuning.send` (CTL-15, FLK-81). */
export interface SendSettings {
  /** Speed of a sent group, px/s. */
  readonly safeSpeed: number;
  /** How fast velocity turns to the wanted one, per s. */
  readonly response: number;
  /** Wanted speed per px still to go, per s, up to the safe speed. */
  readonly arriveGain: number;
  /** Speed is held under `safeSpeed` × this... */
  readonly leaderMargin: number;
  /** ...braking this hard above it, px/s², on top of the steering. */
  readonly brake: number;
  /** A planet in the way is passed this far from its surface, px (DEC-0044). */
  readonly passMargin: number;
}

/** Everything the leader's steering reads, in any order. */
export interface LeaderSettings {
  readonly lead: LeadSettings;
  readonly send: SendSettings;
  readonly avoid: { readonly agility: number };
}

/**
 * The leader's steering in Send for one step (CTL-15, FLK-81), as an acceleration written
 * into `out`. Ported from UI-003 rev 2.
 *
 * Sent somewhere (`goto`), it wants to fly straight there at the safe speed, slowing as it
 * arrives (`send.arriveGain` per px still to go), so it settles on the point and mills there.
 * Holding (`hold`, just switched to Send), it wants to stop. Its velocity turns towards the
 * wanted one at `send.response`, never harder than its agility. Its speed is held under the
 * safe speed × `send.leaderMargin`: coming from Lead faster than that, it also brakes at
 * `send.brake`, so from top speed it slows at about twice its agility (as UI-003 does).
 * Avoidance takes its share of the agility first (FLK-82): `agility` is what it left.
 */
export function sendSteer(
  x: number,
  y: number,
  vx: number,
  vy: number,
  order: Readonly<Order>,
  send: SendSettings,
  agility: number,
  dt: number,
  out: Vec,
): Vec {
  let wantX = 0;
  let wantY = 0;
  if (order.kind === 'goto') {
    const dx = order.x - x;
    const dy = order.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      const k = Math.min(send.arriveGain, send.safeSpeed / distance);
      wantX = dx * k;
      wantY = dy * k;
    }
  }
  let ax = (wantX - vx) * send.response;
  let ay = (wantY - vy) * send.response;
  const a = Math.hypot(ax, ay);
  if (a > agility) {
    ax *= agility / a;
    ay *= agility / a;
  }
  let nx = vx + ax * dt;
  let ny = vy + ay * dt;
  const speed = Math.hypot(nx, ny);
  const cap = send.safeSpeed * send.leaderMargin;
  if (speed > cap) {
    const scale = Math.max(cap, speed - send.brake * dt) / speed;
    nx *= scale;
    ny *= scale;
  }
  out.x = (nx - vx) / dt;
  out.y = (ny - vy) / dt;
  return out;
}

/** Where a sent leader aims this step (one per module: steps never overlap). */
const aim: Order = { kind: 'goto', x: 0, y: 0 };

/**
 * The leader's steering for one step by its group's order: by its pushes in Lead
 * (`leadSteer`), else by where it was sent (`sendSteer`), turning no harder than `agility`,
 * what avoidance left of `avoid.agility` (FLK-82). Sent, it aims past any planet in the way
 * (`routeAround`, by `send.passMargin`), so it never stalls behind one (DEC-0044). The
 * Steering system and the heading line both call this, so the line always shows where the
 * leader will really go.
 */
export function steerLeader(
  x: number,
  y: number,
  vx: number,
  vy: number,
  pushX: number,
  pushY: number,
  order: Readonly<Order>,
  rocks: Readonly<RockList>,
  settings: LeaderSettings,
  agility: number,
  dt: number,
  out: Vec,
): Vec {
  if (order.kind === 'lead') return leadSteer(vx, vy, pushX, pushY, settings.lead, dt, out);
  if (order.kind === 'hold' || rocks.count === 0) {
    return sendSteer(x, y, vx, vy, order, settings.send, agility, dt, out);
  }
  routeAround(x, y, order.x, order.y, rocks, settings.send.passMargin, aim);
  return sendSteer(x, y, vx, vy, aim, settings.send, agility, dt, out);
}

/**
 * What avoidance (`ax`, `ay`) leaves of a spark's agility for its steering (FLK-82, UI-003):
 * never below 0.
 */
export function steeringBudget(agility: number, ax: number, ay: number): number {
  return Math.max(0, agility - Math.hypot(ax, ay));
}

/**
 * One step of movement for spark `i`: acceleration `(ax, ay)` changes its velocity, the speed
 * is capped at `maxSpeed` (`flock.maxSpeed`), then it moves (semi-implicit Euler, as in the
 * approved mockups). Touching planets comes after (`touchRocks`, rocks.ts).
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
