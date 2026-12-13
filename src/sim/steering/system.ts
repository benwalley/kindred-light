import { addThrust, steerLeader, steeringBudget, type Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { steeringContract } from './contract';
import { followModel } from './follow';
import type { LeaderMotion, SteeringModel } from './model';
import { orbitModel } from './orbit';
import { advancePlume } from '../plume';
import { len } from '../vec';

/** Steering models by id (MOD-03). */
export const STEERING_MODELS: Readonly<Record<string, SteeringModel>> = {
  [followModel.id]: followModel,
  [orbitModel.id]: orbitModel,
};

/**
 * `flock.model` picks the look (DEC-0056): 0 `crowd` and 1 `blend` follow by `follow`, 2
 * `orbits` by `orbit` (with the `drift` flocking model).
 */
export function steeringFor(look: number): SteeringModel {
  return Math.round(look) === 2 ? orbitModel : followModel;
}

/**
 * Steering (PH1.7 to PH1.11) with the given steering model for the followers, or, with none, the
 * one `flock.model` picks each step (`steeringFor`). The leader steers
 * first, by its group's order (`steerLeader`: in Lead, the thrust its engine has on, which
 * this step's pushes add to and which stays on (DEC-0065); in Send, where it was sent, with none),
 * so its followers aim at where it will be after this step, not where it was. In Send they
 * want no more than the safe speed × `send.followMargin` (CTL-15); in Lead, enough to catch a
 * leader at top speed.
 *
 * Avoidance has already taken its share of each spark's agility (FLK-82, UI-003): a follower's
 * steering, and the sent leader's, is cut to what is left (`steeringBudget`). The leader in
 * Lead flies by your pushes alone.
 *
 * It also records the leader's path by distance and eases the plume's state (`advancePlume`,
 * DEC-0056), which the `orbit` model and the `drift` flocking model read.
 */
export function createSteering(model?: SteeringModel): SimSystem {
  const steer: Vec = { x: 0, y: 0 };
  const motion: LeaderMotion = { x: 0, y: 0, vx: 0, vy: 0, maxSpeed: 0 };
  return {
    contract: steeringContract,
    step(state: SimState, ctx) {
      const { steerX, steerY, avoidX, avoidY, leader } = state;
      const n = state.sparkCount;
      steerX.fill(0, 0, n);
      steerY.fill(0, 0, n);
      // Depth is rebuilt every step; only the `orbit` model gives sparks one (DEC-0056).
      state.depth.fill(0, 0, n);
      if (leader < 0 || leader >= n) return;
      const { tuning, dt } = ctx;
      const x = state.posX[leader] ?? 0;
      const y = state.posY[leader] ?? 0;
      const vx = state.velX[leader] ?? 0;
      const vy = state.velY[leader] ?? 0;
      const { order, thrust, burn } = state;
      // Pushes change the thrust on, which only Lead's engine uses (DEC-0065).
      if (order.kind === 'lead') {
        addThrust(burn, thrust.x, thrust.y, tuning.lead);
      } else {
        burn.x = 0;
        burn.y = 0;
      }
      const agility = tuning.avoid.agility;
      const budget = steeringBudget(agility, avoidX[leader] ?? 0, avoidY[leader] ?? 0);
      steerLeader(x, y, vx, vy, burn, order, state.rocks, tuning, budget, dt, steer);
      steerX[leader] = steer.x;
      steerY[leader] = steer.y;

      motion.vx = vx + steer.x * dt;
      motion.vy = vy + steer.y * dt;
      motion.x = x + motion.vx * dt;
      motion.y = y + motion.vy * dt;
      // The trail the stream follows: where the leader will be after this step (FLK-62).
      const { trail } = state;
      trail.head = (trail.head + 1) % trail.x.length;
      trail.x[trail.head] = motion.x;
      trail.y[trail.head] = motion.y;
      // The path by distance and the plume, for the `orbits` look (DEC-0056).
      advancePlume(state.path, state.plume, motion.x, motion.y, motion.vx, motion.vy, tuning, dt);
      const follow = tuning.follow;
      motion.maxSpeed =
        order.kind === 'lead'
          ? tuning.lead.topSpeed * follow.speedOverTop + follow.speedExtra
          : // In Send no faster than the safe speed, or than the leader, still braking (DEC-0046).
            Math.max(tuning.send.safeSpeed, len(vx, vy)) * tuning.send.followMargin;
      (model ?? steeringFor(tuning.flock.model)).step(state, motion, steerX, steerY, ctx);

      for (let i = 0; i < n; i++) {
        if (i === leader) continue;
        const ax = avoidX[i] ?? 0;
        const ay = avoidY[i] ?? 0;
        if (ax === 0 && ay === 0) continue;
        const room = steeringBudget(agility, ax, ay);
        const sx = steerX[i] ?? 0;
        const sy = steerY[i] ?? 0;
        const a = len(sx, sy);
        if (a > room) {
          steerX[i] = (sx * room) / a;
          steerY[i] = (sy * room) / a;
        }
      }
    },
  };
}

export const steering: SimSystem = createSteering();
