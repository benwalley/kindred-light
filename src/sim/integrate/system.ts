import { moveSpark } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { integrateContract } from './contract';

export const integrate: SimSystem = {
  contract: integrateContract,
  step(state: SimState, ctx) {
    const { posX, posY, velX, velY, steerX, steerY } = state;
    const maxSpeed = ctx.tuning.flock.maxSpeed;
    for (let i = 0; i < state.sparkCount; i++) {
      moveSpark(posX, posY, velX, velY, i, steerX[i] ?? 0, steerY[i] ?? 0, maxSpeed, ctx.dt);
    }
  },
};
