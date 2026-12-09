import { leadSteer, type Vec } from '../motion';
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
 * Steering (PH1.7, PH1.8) with the given steering model for the followers. The leader steers
 * first, so its followers aim at where it will be after this step, not where it was.
 */
export function createSteering(model: SteeringModel): SimSystem {
  const steer: Vec = { x: 0, y: 0 };
  const motion: LeaderMotion = { x: 0, y: 0, vx: 0, vy: 0 };
  return {
    contract: steeringContract,
    step(state: SimState, ctx) {
      const { steerX, steerY, leader } = state;
      const n = state.sparkCount;
      steerX.fill(0, 0, n);
      steerY.fill(0, 0, n);
      if (leader < 0 || leader >= n) return;
      const vx = state.velX[leader] ?? 0;
      const vy = state.velY[leader] ?? 0;
      leadSteer(vx, vy, state.thrust.x, state.thrust.y, ctx.tuning.lead, ctx.dt, steer);
      steerX[leader] = steer.x;
      steerY[leader] = steer.y;

      motion.vx = vx + steer.x * ctx.dt;
      motion.vy = vy + steer.y * ctx.dt;
      motion.x = (state.posX[leader] ?? 0) + motion.vx * ctx.dt;
      motion.y = (state.posY[leader] ?? 0) + motion.vy * ctx.dt;
      model.step(state, motion, steerX, steerY, ctx);
    },
  };
}

export const steering: SimSystem = createSteering(followModel);
