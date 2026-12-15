import { avoidReach, RockField } from '../rocks';
import { MAX_GROUPS, type SimState } from '../state';
import type { SimSystem } from '../system';
import { fieldContract } from './contract';

/**
 * Field (PH1.10): the planets near each group this step, in that group's own list (DEC-0076).
 * A planet is kept when any spark of the group could feel it this step: within its pull
 * (`rock.pullRange` radii), or within the farthest a spark looks or bends (`avoidReach`) plus
 * clearance of its surface, plus one step of travel at the speed limit. Each group gets its own
 * box round its sparks, so groups far apart never fill the space between them with planets
 * that every spark would have to check.
 */
export function createField(): SimSystem {
  const field = new RockField();
  const minX = new Float64Array(MAX_GROUPS);
  const minY = new Float64Array(MAX_GROUPS);
  const maxX = new Float64Array(MAX_GROUPS);
  const maxY = new Float64Array(MAX_GROUPS);
  return {
    contract: fieldContract,
    step(state: SimState, ctx) {
      const { posX, posY, group, rocks } = state;
      const n = state.sparkCount;
      minX.fill(Infinity);
      minY.fill(Infinity);
      maxX.fill(-Infinity);
      maxY.fill(-Infinity);
      for (let i = 0; i < n; i++) {
        const g = group[i] ?? 0;
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        if (x < (minX[g] ?? 0)) minX[g] = x;
        if (x > (maxX[g] ?? 0)) maxX[g] = x;
        if (y < (minY[g] ?? 0)) minY[g] = y;
        if (y > (maxY[g] ?? 0)) maxY[g] = y;
      }
      for (const list of rocks) list.count = 0;
      if (n === 0) return;
      const { avoid, rock, flock } = ctx.tuning;
      const padPx =
        avoidReach(avoid, flock.maxSpeed) +
        avoid.clearance +
        rock.contactMargin +
        flock.maxSpeed * ctx.dt;
      const padRadii = Math.max(0, rock.pullRange - 1);
      for (let g = 0; g < rocks.length; g++) {
        const list = rocks[g];
        // A slot with no sparks keeps an empty list.
        if (!list || !((minX[g] ?? Infinity) <= (maxX[g] ?? -Infinity))) continue;
        field.gather(
          state.seed,
          ctx.tuning.field,
          minX[g] ?? 0,
          minY[g] ?? 0,
          maxX[g] ?? 0,
          maxY[g] ?? 0,
          padPx,
          padRadii,
          list,
        );
      }
    },
  };
}

export const field: SimSystem = createField();
