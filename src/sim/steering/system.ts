import { addBurn, steerLeader, steeringBudget, type Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { steeringContract } from './contract';
import { followModel } from './follow';
import type { LeaderMotion, SteeringModel } from './model';
import { len } from '../vec';

/** Steering models by id (MOD-03). A choice on the tuning panel comes with a second model. */
export const STEERING_MODELS: Readonly<Record<string, SteeringModel>> = {
  [followModel.id]: followModel,
};

/**
 * Steering (PH1.7 to PH1.10) with the given steering model for the followers. The leader steers
 * first, by its group's order (`steerLeader`: in Lead, its pushes, added to the burn its engine
 * spends at `lead.acceleration` (DEC-0046); in Send, where it was sent, with no burn),
 * so its followers aim at where it will be after this step, not where it was. In Send they
 * want no more than the safe speed × `send.followMargin` (CTL-15); in Lead, enough to catch a
 * leader at top speed.
 *
 * Avoidance has already taken its share of each spark's agility (FLK-82, UI-003): a follower's
 * steering, and the sent leader's, is cut to what is left (`steeringBudget`). The leader in
 * Lead flies by your pushes alone.
 */
export function createSteering(model: SteeringModel): SimSystem {
  const steer: Vec = { x: 0, y: 0 };
  const motion: LeaderMotion = { x: 0, y: 0, vx: 0, vy: 0, maxSpeed: 0 };
  return {
    contract: steeringContract,
    step(state: SimState, ctx) {
      const { steerX, steerY, avoidX, avoidY, leader } = state;
      const n = state.sparkCount;
      steerX.fill(0, 0, n);
      steerY.fill(0, 0, n);
      if (leader < 0 || leader >= n) return;
      const { tuning, dt } = ctx;
      const x = state.posX[leader] ?? 0;
      const y = state.posY[leader] ?? 0;
      const vx = state.velX[leader] ?? 0;
      const vy = state.velY[leader] ?? 0;
      const { order, thrust, burn } = state;
      // Pushes go into the burn, which only Lead's engine spends (DEC-0046).
      if (order.kind === 'lead') {
        addBurn(burn, thrust.x, thrust.y, tuning.lead);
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
      const follow = tuning.follow;
      motion.maxSpeed =
        order.kind === 'lead'
          ? tuning.lead.topSpeed * follow.speedOverTop + follow.speedExtra
          : // In Send no faster than the safe speed, or than the leader, still braking (DEC-0046).
            Math.max(tuning.send.safeSpeed, len(vx, vy)) * tuning.send.followMargin;
      model.step(state, motion, steerX, steerY, ctx);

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

export const steering: SimSystem = createSteering(followModel);
