import type { Vec } from '../motion';
import { NO_ROCKS, rockPull } from '../rocks';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { forcesContract } from './contract';

/** Forces (PH1.10): rock pull on every spark (rocks.ts, WLD-40). */
export function createForces(): SimSystem {
  const pull: Vec = { x: 0, y: 0 };
  return {
    contract: forcesContract,
    step(state: SimState, ctx) {
      const { posX, posY, forceX, forceY, rocks, rockSlot } = state;
      const rock = ctx.tuning.rock;
      for (let i = 0; i < state.sparkCount; i++) {
        rockPull(posX[i] ?? 0, posY[i] ?? 0, rocks[rockSlot[i] ?? 0] ?? NO_ROCKS, rock, pull);
        forceX[i] = pull.x;
        forceY[i] = pull.y;
      }
    },
  };
}

export const forces: SimSystem = createForces();
