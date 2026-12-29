/**
 * The movement rules shared by the systems and the heading line (UI-003): the heading line
 * runs these same functions on a copy, at the same step length, so it shows exactly where the
 * leader will go. Change movement here and both follow.
 *
 * Each function works on plain numbers or one entry of the spark arrays and allocates nothing
 * (SIM-05).
 */

import type { Tuning } from '../config/tuning';
import { pullAt, routeAround, type RockList } from './rocks';
import type { Order } from './state';
import { len } from './vec';

/** A 2D vector to write into, so callers can reuse one. */
export interface Vec {
  x: number;
  y: number;
}

/** What the leader's flying needs from `tuning.lead` (CTL-14). */
export interface LeadSettings {
  /** Speed a full-length swipe adds at once, px/s (DEC-0080). */
  readonly kick: number;
  /** How hard braking (a finger held still) slows it, px/s² (CTL-21, DEC-0082). */
  readonly brake: number;
  /** The leader's top speed, px/s. */
  readonly topSpeed: number;
  /** How hard its engine slows and stops it in Send, px/s²: a heavy rocket (DEC-0046). */
  readonly acceleration: number;
  /** Friction while coasting, per second: 0, there is none in space (DEC-0040). */
  readonly drag: number;
  /** A planet's orbit catches the leader within this far of its surface, px (CTL-20). */
  readonly orbitReach: number;
  /** The orbit it holds, this far above the surface, px (CTL-20). */
  readonly orbitAltitude: number;
  /** How fast its velocity turns to the orbit's, per s (CTL-20). */
  readonly orbitResponse: number;
  /** The most its engine spends holding the orbit, px/s² (CTL-20). */
  readonly orbitThrust: number;
  /** It is caught below the orbit's speed × this (CTL-20). */
  readonly orbitCatch: number;
  /** After a push the orbit lets it go for this long, s (DEC-0080). */
  readonly orbitRelease: number;
}

/**
 * The leader's steering in Lead for one step (CTL-14), as an acceleration written into `out`.
 *
 * A swipe is a small kick (DEC-0080): this step's pushes add `kick`, px/s, to its velocity at
 * once, and then nothing more: it does not keep speeding up. About `lead.topSpeed / kick` full
 * swipes (about 83, DEC-0113) take it from rest to `lead.topSpeed`, which holds its speed. Swipes against its way slow it. While
 * `braking` (a finger held still, CTL-21, DEC-0082) its speed drops by `lead.brake` px/s² until
 * it stops, along the way it was going. Between swipes it coasts, slowed only by `lead.drag` (0: there is no friction in space, DEC-0040).
 * The acceleration is whatever makes that change in one step of `dt`, so Integrate, which owns
 * velocity, makes it (MOD-02).
 */
export function leadSteer(
  vx: number,
  vy: number,
  kick: Readonly<Vec>,
  braking: boolean,
  lead: LeadSettings,
  dt: number,
  out: Vec,
): Vec {
  const keep = Math.max(0, 1 - lead.drag * dt);
  let nx = (vx + kick.x) * keep;
  let ny = (vy + kick.y) * keep;
  const speed = len(nx, ny);
  const most = braking
    ? Math.min(lead.topSpeed, Math.max(0, speed - lead.brake * dt))
    : lead.topSpeed;
  if (speed > most && speed > 0) {
    const scale = most / speed;
    nx *= scale;
    ny *= scale;
  }
  out.x = (nx - vx) / dt;
  out.y = (ny - vy) / dt;
  return out;
}

/**
 * Writes this step's kick into `out`, px/s: the step's pushes (`pushX`, `pushY`, each push's
 * strength along its direction) × `lead.kick` (DEC-0080).
 */
export function kickFrom(
  pushX: number,
  pushY: number,
  lead: Pick<LeadSettings, 'kick'>,
  out: Vec,
): Vec {
  out.x = pushX * lead.kick;
  out.y = pushY * lead.kick;
  return out;
}

/**
 * How long the orbit still lets the leader go, s, after this step (CTL-20, DEC-0080): a push
 * sets it to `lead.orbitRelease`; otherwise it counts down by `dt`, never below 0. Steering and
 * the heading line both call this, so the line knows when an orbit will catch the leader.
 */
export function orbitFreeAfter(
  free: number,
  pushed: boolean,
  lead: Pick<LeadSettings, 'orbitRelease'>,
  dt: number,
): number {
  return pushed ? lead.orbitRelease : Math.max(0, free - dt);
}

/** What the leader's travel in Send needs from `tuning.send` (CTL-15, FLK-81). */
export interface SendSettings {
  /** Speed of a sent group, px/s. */
  readonly safeSpeed: number;
  /** How fast velocity turns to the wanted one, per s. */
  readonly response: number;
  /** Wanted speed per px still to go, per s, up to the safe speed. */
  readonly arriveGain: number;
  /** Speed is held under `safeSpeed` × this; above it, the engine slows it (DEC-0046). */
  readonly leaderMargin: number;
  /** A planet in the way is passed this far from its surface, px (DEC-0044). */
  readonly passMargin: number;
}

/** Everything the leader's steering reads, in any order. */
export interface LeaderSettings {
  readonly lead: LeadSettings;
  readonly rock: Tuning['rock'];
  readonly send: SendSettings;
  readonly avoid: { readonly agility: number };
}

/**
 * The leader's steering in Send for one step (CTL-15, FLK-81), as an acceleration written
 * into `out`. Ported from UI-003 rev 2, with the leader's engine for slowing (DEC-0046).
 *
 * Sent somewhere (`goto`), it wants to fly straight there at the safe speed, slowing as it
 * arrives (`send.arriveGain` per px still to go), so it settles on the point and mills there.
 * Holding (`hold`, just switched to Send), it wants to stop. Its velocity turns towards the
 * wanted one at `send.response`, never harder than its agility; holding, never harder than its
 * engine either (`engine`, `lead.acceleration`): it stops no faster than it can speed up.
 * Its speed is held under the safe speed × `send.leaderMargin`: coming from Lead faster than
 * that, it slows by its engine, `engine` px/s², and no faster, down to that speed. Avoidance
 * takes its share of the agility first (FLK-82): `agility` is what it left.
 */
export function sendSteer(
  x: number,
  y: number,
  vx: number,
  vy: number,
  order: Readonly<Order>,
  send: SendSettings,
  agility: number,
  engine: number,
  dt: number,
  out: Vec,
): Vec {
  let wantX = 0;
  let wantY = 0;
  if (order.kind === 'goto') {
    const dx = order.x - x;
    const dy = order.y - y;
    const distance = len(dx, dy);
    if (distance > 0) {
      const k = Math.min(send.arriveGain, send.safeSpeed / distance);
      wantX = dx * k;
      wantY = dy * k;
    }
  }
  const most = order.kind === 'hold' ? Math.min(agility, engine) : agility;
  let ax = (wantX - vx) * send.response;
  let ay = (wantY - vy) * send.response;
  const a = len(ax, ay);
  if (a > most) {
    ax *= most / a;
    ay *= most / a;
  }
  let nx = vx + ax * dt;
  let ny = vy + ay * dt;
  const before = len(vx, vy);
  const speed = len(nx, ny);
  const cap = send.safeSpeed * send.leaderMargin;
  // No faster than the cap, or, above it, than the engine can slow it to in a step; and above
  // it, no slower than that either: it never stops faster than it speeds up (DEC-0046).
  const slowest = before - engine * dt;
  let target = Math.min(speed, before > cap ? Math.max(cap, slowest) : cap);
  if (before > cap && target < slowest) target = slowest;
  if (speed !== target) {
    if (speed > 0) {
      nx *= target / speed;
      ny *= target / speed;
    } else if (before > 0) {
      nx = (vx / before) * target;
      ny = (vy / before) * target;
    }
  }
  out.x = (nx - vx) / dt;
  out.y = (ny - vy) / dt;
  return out;
}

/** Where a sent leader aims this step (one per module: steps never overlap). */
const aim: Order = { kind: 'goto', x: 0, y: 0 };

/**
 * The leader's steering for one step by its group's order: by this step's kick in Lead
 * (`leadSteer`, `kick`, px/s; DEC-0080) and braking while `braking` (CTL-21, DEC-0082), held by
 * a planet's orbit when `holdOrbit` (no push or braking for `lead.orbitRelease`, CTL-20), else by where it was sent (`sendSteer`), turning no harder than `agility`,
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
  kick: Readonly<Vec>,
  braking: boolean,
  holdOrbit: boolean,
  order: Readonly<Order>,
  rocks: Readonly<RockList>,
  settings: LeaderSettings,
  agility: number,
  dt: number,
  out: Vec,
): Vec {
  if (order.kind === 'lead') {
    leadSteer(vx, vy, kick, braking, settings.lead, dt, out);
    if (holdOrbit && rocks.count > 0) {
      orbitHold(x, y, vx, vy, rocks, settings.lead, settings.rock, out);
    }
    return out;
  }
  if (order.kind === 'hold' || rocks.count === 0) {
    return sendSteer(
      x,
      y,
      vx,
      vy,
      order,
      settings.send,
      agility,
      settings.lead.acceleration,
      dt,
      out,
    );
  }
  routeAround(x, y, order.x, order.y, rocks, settings.send.passMargin, aim);
  return sendSteer(x, y, vx, vy, aim, settings.send, agility, settings.lead.acceleration, dt, out);
}

/**
 * The leader never rests on a planet in Lead (CTL-20): with no push for `lead.orbitRelease` s
 * (DEC-0080), within `lead.orbitReach` of a planet's surface and slower than `lead.orbitCatch` ×
 * the speed of a circular orbit `lead.orbitAltitude` above it, its engine takes it into that
 * orbit (or keeps it there), adding to `out`. It keeps the way round it was going
 * (anticlockwise if it was falling straight in) and turns its velocity to the orbit's at
 * `lead.orbitResponse`, spending at most `lead.orbitThrust`. The planet's pull does the rest. A
 * push lets it go for `lead.orbitRelease` s; a faster leader passes or hits as before (FLK-83),
 * and a hit slows it until the orbit catches it.
 */
export function orbitHold(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rocks: Readonly<RockList>,
  lead: LeadSettings,
  rock: Tuning['rock'],
  out: Vec,
): Vec {
  if (!(lead.orbitThrust > 0) || !(lead.orbitResponse > 0)) return out;
  let best = -1;
  let nearest = lead.orbitReach;
  for (let k = 0; k < rocks.count; k++) {
    const r = rocks.r[k] ?? 0;
    const reach = r + lead.orbitReach;
    const dx = x - (rocks.x[k] ?? 0);
    const dy = y - (rocks.y[k] ?? 0);
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const above = len(dx, dy) - r;
    if (above <= nearest) {
      nearest = above;
      best = k;
    }
  }
  if (best < 0) return out;
  const r = rocks.r[best] ?? 0;
  const dx = x - (rocks.x[best] ?? 0);
  const dy = y - (rocks.y[best] ?? 0);
  const d = len(dx, dy);
  if (d === 0) return out;
  const orbit = r + lead.orbitAltitude;
  const speed = Math.sqrt(pullAt(r, orbit, rock) * orbit);
  if (!(speed > 0) || len(vx, vy) >= speed * lead.orbitCatch) return out;
  // Outward (nx, ny); along the orbit (tx, ty), the way it is already going round.
  const nx = dx / d;
  const ny = dy / d;
  const way = nx * vy - ny * vx < 0 ? -1 : 1;
  const tx = -ny * way;
  const ty = nx * way;
  const climb = Math.max(-speed, Math.min(speed, (orbit - d) * lead.orbitResponse));
  let ax = (tx * speed + nx * climb - vx) * lead.orbitResponse;
  let ay = (ty * speed + ny * climb - vy) * lead.orbitResponse;
  const a = len(ax, ay);
  if (a > lead.orbitThrust) {
    ax *= lead.orbitThrust / a;
    ay *= lead.orbitThrust / a;
  }
  out.x += ax;
  out.y += ay;
  return out;
}

/**
 * What avoidance (`ax`, `ay`) leaves of a spark's agility for its steering (FLK-82, UI-003):
 * never below 0.
 */
export function steeringBudget(agility: number, ax: number, ay: number): number {
  return Math.max(0, agility - len(ax, ay));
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
  const speed = len(vx, vy);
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
