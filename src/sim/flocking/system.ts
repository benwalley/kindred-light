import { timeToContact } from '../rocks';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { flockingContract } from './contract';
import { crowdModel } from './crowd';
import { keepFlockingGuarantees, surfaceFade } from './guarantees';
import type { FlockingModel } from './model';

/** Flocking models by id (MOD-03). A choice on the tuning panel comes with `blend` (PH1.11). */
export const FLOCKING_MODELS: Readonly<Record<string, FlockingModel>> = {
  [crowdModel.id]: crowdModel,
};

/**
 * Flocking (PH1.8) with the given model. Each step: zero the accelerations, let the model add
 * its own, then keep the guarantees (guarantees.ts). Since PH1.10 each spark's flocking fades
 * by its time to contact with a planet along its velocity (FLK-22), so a landing's speed is
 * set by its flight, not by a swirl.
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
      const { posX, posY, velX, velY, rocks } = state;
      const fadeTime = ctx.tuning.flock.surfaceFadeTime;
      const margin = ctx.tuning.rock.contactMargin;
      for (let i = 0; i < n; i++) {
        fade[i] =
          rocks.count === 0
            ? 1
            : surfaceFade(
                timeToContact(
                  posX[i] ?? 0,
                  posY[i] ?? 0,
                  velX[i] ?? 0,
                  velY[i] ?? 0,
                  rocks,
                  margin,
                ),
                fadeTime,
              );
      }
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
