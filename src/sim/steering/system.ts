import { steerLeader, type Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { steeringContract } from './contract';
import { followModel } from './follow';
import type { LeaderMotion, SteeringModel } from './model';

/** Steering models by id (MOD-03). A choice on the tuning panel comes with a second model. */
export const STEERING_MODELS: Readonly<Record<string, SteeringModel>> = {
  [followModel.id]: followModel,
};

/**
 * Steering (PH1.7 to PH1.9) with the given steering model for the followers. The leader steers
 * first, by its group's order (`steerLeader`: its pushes in Lead, where it was sent in Send),
 * so its followers aim at where it will be after this step, not where it was. In Send they
 * want no more than the safe speed × `send.followMargin` (CTL-15); in Lead, enough to catch a
 * leader at top speed.
 */
export function createSteering(model: SteeringModel): SimSystem {
  const steer: Vec = { x: 0, y: 0 };
  const motion: LeaderMotion = { x: 0, y: 0, vx: 0, vy: 0, maxSpeed: 0 };
  return {
    contract: steeringContract,
    step(state: SimState, ctx) {
      const { steerX, steerY, leader } = state;
      const n = state.sparkCount;
      steerX.fill(0, 0, n);
      steerY.fill(0, 0, n);
      if (leader < 0 || leader >= n) return;
      const { tuning, dt } = ctx;
      const x = state.posX[leader] ?? 0;
      const y = state.posY[leader] ?? 0;
      const vx = state.velX[leader] ?? 0;
      const vy = state.velY[leader] ?? 0;
      const { order, thrust } = state;
      steerLeader(x, y, vx, vy, thrust.x, thrust.y, order, tuning, dt, steer);
      steerX[leader] = steer.x;
      steerY[leader] = steer.y;

      motion.vx = vx + steer.x * dt;
      motion.vy = vy + steer.y * dt;
      motion.x = x + motion.vx * dt;
      motion.y = y + motion.vy * dt;
      const follow = tuning.follow;
      motion.maxSpeed =
        order.kind === 'lead'
          ? tuning.lead.topSpeed * follow.speedOverTop + follow.speedExtra
          : tuning.send.safeSpeed * tuning.send.followMargin;
      model.step(state, motion, steerX, steerY, ctx);
    },
  };
}

export const steering: SimSystem = createSteering(followModel);
