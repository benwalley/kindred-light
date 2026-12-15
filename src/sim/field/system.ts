import { avoidReach, RockField } from '../rocks';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { fieldContract } from './contract';

/**
 * Field (PH1.10): the planets near the flock this step. A planet is kept when any spark could
 * feel it this step: within its pull (`rock.pullRange` radii), or within the farthest a spark
 * looks or bends (`avoidReach`) plus clearance of its surface, plus one step of travel at the
 * speed limit.
 */
export function createField(): SimSystem {
  const field = new RockField();
  return {
    contract: fieldContract,
    step(state: SimState, ctx) {
      const { posX, posY } = state;
      const n = state.sparkCount;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      state.rocks.count = 0;
      if (n === 0) return;
      const { avoid, rock, flock } = ctx.tuning;
      const padPx =
        avoidReach(avoid, flock.maxSpeed) +
        avoid.clearance +
        rock.contactMargin +
        flock.maxSpeed * ctx.dt;
      const padRadii = Math.max(0, rock.pullRange - 1);
      field.gather(
        state.seed,
        ctx.tuning.field,
        minX,
        minY,
        maxX,
        maxY,
        padPx,
        padRadii,
        state.rocks,
      );
    },
  };
}

export const field: SimSystem = createField();
