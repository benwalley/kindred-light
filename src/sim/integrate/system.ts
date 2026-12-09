import { moveSpark } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { integrateContract } from './contract';

export const integrate: SimSystem = {
  contract: integrateContract,
  step(state: SimState, ctx) {
    const { posX, posY, velX, velY, steerX, steerY, flockX, flockY } = state;
    const maxSpeed = ctx.tuning.flock.maxSpeed;
    for (let i = 0; i < state.sparkCount; i++) {
      const ax = (steerX[i] ?? 0) + (flockX[i] ?? 0);
      const ay = (steerY[i] ?? 0) + (flockY[i] ?? 0);
      moveSpark(posX, posY, velX, velY, i, ax, ay, maxSpeed, ctx.dt);
    }
  },
};
