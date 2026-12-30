import type { Tuning } from '../config/tuning';
import { avoidanceFor } from './avoidance/system';
import { moveSpark, orbitFreeAfter, steerLeader, steeringBudget, type Vec } from './motion';
import { avoidReach, createRockList, RockField, rockPull, touchRocks, type Touch } from './rocks';
import { flying as isFlying, ledLeader, orderOf, type Order, type SimState } from './state';

/**
 * The heading line (UI-003, DEC-0038): where the leader will go if you give no more commands:
 * in Lead, where it coasts; in Send, its way to where it was sent (drawn only in Lead).
 *
 * It copies the leader's position and velocity and steps the copy forward with the same
 * functions, the same step length and the same number rounding the systems use, in the same
 * order: Avoidance (in Send), Steering by the group's order with no new push (in Lead it coasts,
 * and a planet's orbit catches it once a push has let it go long enough, DEC-0080), rock pull
 * (Forces), then Integrate, which moves it and keeps it out of planets. It never touches the live state.
 * The path is exactly where the leader will be after each step (tested). Since PH1.10 it ends
 * where the leader would first touch a planet, with how fast it would be going into the
 * surface, so the screen can say whether that hit would hurt (FLK-84, UI-003).
 */
export interface HeadingPath {
  /** One point per sim step, in world px. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Points in use. */
  count: number;
  /** Sim seconds between points: one step. */
  stepSeconds: number;
  /** Whether the path ends on a planet: its last point is where the leader would touch it. */
  hit: boolean;
  /** How fast the leader would be going into that planet's surface, px/s. */
  hitSpeed: number;
}

/** A path with room for `seconds` of sim time at `hz` steps per second. */
export function createHeadingPath(seconds: number, hz: number): HeadingPath {
  const capacity = Math.max(1, Math.ceil(seconds * hz));
  return {
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    count: 0,
    stepSeconds: 1 / hz,
    hit: false,
    hitSpeed: 0,
  };
}

export interface HeadingPredictor {
  /** Fills `path` for `tuning.lead.headingHorizon` sim seconds or until the path is full. */
  predict(path: HeadingPath): void;
}

/** The heading line gives no new push. */
const NO_KICK: Readonly<Vec> = { x: 0, y: 0 };

export function createHeadingPredictor(
  state: Readonly<SimState>,
  tuning: Tuning,
): HeadingPredictor {
  // A one-spark copy in the same number format as the spark arrays, so every step rounds the
  // same way the real one does.
  const posX = new Float32Array(1);
  const posY = new Float32Array(1);
  const velX = new Float32Array(1);
  const velY = new Float32Array(1);
  const avoidX = new Float32Array(1);
  const avoidY = new Float32Array(1);
  const steerX = new Float32Array(1);
  const steerY = new Float32Array(1);
  const forceX = new Float32Array(1);
  const forceY = new Float32Array(1);
  const out: Vec = { x: 0, y: 0 };
  const touch: Touch = { rock: -1, speed: 0 };
  const field = new RockField();
  const rocks = createRockList();
  const order: Order = { kind: 'lead', x: 0, y: 0 };

  return {
    predict(path) {
      path.count = 0;
      path.hit = false;
      path.hitSpeed = 0;
      // The leader of the group you fly or flew last (DEC-0131).
      const i = ledLeader(state);
      if (i < 0) return;
      posX[0] = state.posX[i] ?? 0;
      posY[0] = state.posY[i] ?? 0;
      velX[0] = state.velX[i] ?? 0;
      velY[0] = state.velY[i] ?? 0;
      // How long an orbit still lets the leader go, counted down as Steering will (DEC-0080).
      const flying = isFlying(state);
      orderOf(state, state.led, order);
      let free = flying ? state.orbitFree : 0;
      // Braking goes on until a command ends it, so the line shows it (DEC-0082).
      const braking = flying && state.braking;

      const dt = 1 / tuning.sim.hz;
      const maxSpeed = tuning.flock.maxSpeed;
      const steps = Math.min(path.x.length, Math.round(tuning.lead.headingHorizon * tuning.sim.hz));
      const agility = tuning.avoid.agility;

      // Every planet the leader could reach in that time, at the speed limit.
      const reach = maxSpeed * steps * dt;
      const x0 = posX[0] ?? 0;
      const y0 = posY[0] ?? 0;
      const { avoid, rock } = tuning;
      const padPx =
        avoidReach(avoid, maxSpeed) + avoid.clearance + rock.contactMargin + maxSpeed * dt;
      const padRadii = Math.max(0, rock.pullRange - 1);
      field.gather(
        state.seed,
        tuning.field,
        x0 - reach,
        y0 - reach,
        x0 + reach,
        y0 + reach,
        padPx,
        padRadii,
        rocks,
      );

      for (let k = 0; k < steps; k++) {
        const x = posX[0] ?? 0;
        const y = posY[0] ?? 0;
        const vx = velX[0] ?? 0;
        const vy = velY[0] ?? 0;
        if (flying || rocks.count === 0) {
          avoidX[0] = avoidY[0] = 0;
        } else {
          avoidanceFor(avoid).steer(x, y, vx, vy, rocks, avoid, out);
          avoidX[0] = out.x;
          avoidY[0] = out.y;
        }
        const budget = steeringBudget(agility, avoidX[0] ?? 0, avoidY[0] ?? 0);
        if (flying) free = orbitFreeAfter(free, braking, tuning.lead, dt);
        const hold = !braking && free <= 0;
        steerLeader(x, y, vx, vy, NO_KICK, braking, hold, order, rocks, tuning, budget, dt, out);
        steerX[0] = out.x;
        steerY[0] = out.y;
        rockPull(x, y, rocks, rock, out);
        forceX[0] = out.x;
        forceY[0] = out.y;
        // Added in Integrate's order; the leader has no flocking.
        const ax = (steerX[0] ?? 0) + (avoidX[0] ?? 0) + (forceX[0] ?? 0) + 0;
        const ay = (steerY[0] ?? 0) + (avoidY[0] ?? 0) + (forceY[0] ?? 0) + 0;
        moveSpark(posX, posY, velX, velY, 0, ax, ay, maxSpeed, dt);
        if (rocks.count > 0) touchRocks(posX, posY, velX, velY, 0, rocks, rock, touch);
        path.x[k] = posX[0] ?? 0;
        path.y[k] = posY[0] ?? 0;
        path.count = k + 1;
        if (rocks.count > 0 && touch.rock >= 0) {
          path.hit = true;
          path.hitSpeed = touch.speed;
          break;
        }
      }
      path.stepSeconds = dt;
    },
  };
}
