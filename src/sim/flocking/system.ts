import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { flockingContract } from './contract';
import { crowdModel } from './crowd';
import { keepFlockingGuarantees } from './guarantees';
import type { FlockingModel } from './model';

/** Flocking models by id (MOD-03). A choice on the tuning panel comes with `blend` (PH1.11). */
export const FLOCKING_MODELS: Readonly<Record<string, FlockingModel>> = {
  [crowdModel.id]: crowdModel,
};

/**
 * Flocking (PH1.8) with the given model. Each step: zero the accelerations, let the model add
 * its own, then keep the guarantees (guarantees.ts). Until planets arrive (PH1.10) no spark is
 * near a surface, so every spark keeps all its flocking (FLK-22).
 */
export function createFlocking(model: FlockingModel): SimSystem {
  let fade = new Float32Array(0);
  return {
    contract: flockingContract,
    step(state: SimState, ctx) {
      const { flockX, flockY } = state;
      const n = state.sparkCount;
      flockX.fill(0, 0, n);
      flockY.fill(0, 0, n);
      model.step(state, flockX, flockY, ctx);
      if (fade.length < n) fade = new Float32Array(flockX.length).fill(1);
      keepFlockingGuarantees(
        state,
        flockX,
        flockY,
        fade,
        ctx.tuning.flock.maxRelativeSpeed,
        ctx.dt,
      );
    },
  };
}

export const flocking: SimSystem = createFlocking(crowdModel);
