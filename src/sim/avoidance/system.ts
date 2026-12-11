import type { Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { avoidanceContract } from './contract';
import { lookAheadModel } from './look-ahead';
import type { AvoidanceModel } from './model';

/** Avoidance models by id (MOD-03). A choice on the tuning panel comes with a second model. */
export const AVOIDANCE_MODELS: Readonly<Record<string, AvoidanceModel>> = {
  [lookAheadModel.id]: lookAheadModel,
};

/** The model the game runs: the heading line uses it too, so it shows the same flight. */
export const AVOIDANCE: AvoidanceModel = lookAheadModel;

/**
 * Avoidance (PH1.10) with the given model: every spark's turn away from planets this step.
 * The leader turns only in Send; in Lead its entry is 0 (UI-003: you fly it yourself).
 */
export function createAvoidance(model: AvoidanceModel): SimSystem {
  const out: Vec = { x: 0, y: 0 };
  return {
    contract: avoidanceContract,
    step(state: SimState, ctx) {
      const { posX, posY, velX, velY, avoidX, avoidY, rocks, leader } = state;
      const n = state.sparkCount;
      const avoid = ctx.tuning.avoid;
      const flying = state.order.kind === 'lead';
      for (let i = 0; i < n; i++) {
        if (rocks.count === 0 || (i === leader && flying)) {
          avoidX[i] = 0;
          avoidY[i] = 0;
          continue;
        }
        model.steer(posX[i] ?? 0, posY[i] ?? 0, velX[i] ?? 0, velY[i] ?? 0, rocks, avoid, out);
        avoidX[i] = out.x;
        avoidY[i] = out.y;
      }
    },
  };
}

export const avoidance: SimSystem = createAvoidance(AVOIDANCE);
