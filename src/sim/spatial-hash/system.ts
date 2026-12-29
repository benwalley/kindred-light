import { GONE, HELD, type SimState } from '../state';
import type { SimSystem } from '../system';
import { spatialHashContract } from './contract';

export const spatialHash: SimSystem = {
  contract: spatialHashContract,
  step(state: SimState, ctx) {
    state.grid.build(
      state.posX,
      state.posY,
      state.sparkCount,
      ctx.tuning.flock.cellSize,
      state.group,
      GONE,
      HELD,
    );
  },
};
