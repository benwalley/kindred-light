import { leadSteer, type Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { steeringContract } from './contract';

const steer: Vec = { x: 0, y: 0 };

/**
 * Steering (PH1.7). Only the leader steers yet; every other spark gets none until the follow
 * model arrives (PH1.8).
 */
export const steering: SimSystem = {
  contract: steeringContract,
  step(state: SimState, ctx) {
    const { steerX, steerY, leader } = state;
    const n = state.sparkCount;
    steerX.fill(0, 0, n);
    steerY.fill(0, 0, n);
    if (leader < 0 || leader >= n) return;
    leadSteer(
      state.velX[leader] ?? 0,
      state.velY[leader] ?? 0,
      state.thrust.x,
      state.thrust.y,
      ctx.tuning.lead,
      ctx.dt,
      steer,
    );
    steerX[leader] = steer.x;
    steerY[leader] = steer.y;
  },
};
