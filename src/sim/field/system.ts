import { avoidReach, createRockList, RockField } from '../rocks';
import { outOfPlay, type SimState } from '../state';
import type { SimSystem } from '../system';
import { fieldContract } from './contract';

/**
 * How big a patch of sparks sharing one planet list is, px (DEC-0077): about a planet tile, so
 * a flock spans a few patches and a spark left behind gets a patch, and a short list, of its own.
 * A technical size, not a feel number: it changes how fast a step is, never what it does.
 */
export const FIELD_CELL = 512;

/** The `rockSlot` of a spark that went out: no list, so it looks at no planets (DEC-0089). */
export const NO_LIST = 0xffffffff;

/**
 * Field (PH1.10): the planets near each patch of sparks this step (DEC-0077). Sparks are sorted
 * into `FIELD_CELL` squares; each square with sparks in it gets its own list in `rocks`, holding
 * every planet any of its sparks could feel this step: within its pull (`rock.pullRange` radii),
 * or within the farthest a spark looks or bends (`avoidReach`) plus clearance of its surface,
 * plus one step of travel at the speed limit. `rockSlot` says which list each spark uses.
 *
 * So the planets a spark checks depend only on where it is, never on how far its group has
 * spread: sparks knocked off course and left far behind (or groups sent far apart, DEC-0076)
 * no longer fill a box the size of the whole flight with planets every spark must check. Lists
 * keep the field's order, so a spark sees the planets near it in the same order as before.
 */
export function createField(): SimSystem {
  const field = new RockField();
  // An open-addressed table from square to list, sized to twice the sparks, rebuilt each step.
  let mask = 0;
  let keyX = new Int32Array(0);
  let keyY = new Int32Array(0);
  let slotOf = new Int32Array(0);
  // Each list's box round its sparks.
  let minX = new Float64Array(0);
  let minY = new Float64Array(0);
  let maxX = new Float64Array(0);
  let maxY = new Float64Array(0);
  return {
    contract: fieldContract,
    step(state: SimState, ctx) {
      const { posX, posY, rocks, rockSlot, group } = state;
      const n = state.sparkCount;
      for (const list of rocks) list.count = 0;
      if (n === 0) return;
      if (slotOf.length < n * 2) {
        let size = 64;
        while (size < n * 2) size *= 2;
        mask = size - 1;
        keyX = new Int32Array(size);
        keyY = new Int32Array(size);
        slotOf = new Int32Array(size);
        minX = new Float64Array(size);
        minY = new Float64Array(size);
        maxX = new Float64Array(size);
        maxY = new Float64Array(size);
      }
      slotOf.fill(-1);
      let lists = 0;
      for (let i = 0; i < n; i++) {
        // A spark out of play looks at no planets (DEC-0089, DEC-0122): no list for where it was.
        if (outOfPlay(group[i] ?? 0)) {
          rockSlot[i] = NO_LIST;
          continue;
        }
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        const cx = Math.floor(x / FIELD_CELL) | 0;
        const cy = Math.floor(y / FIELD_CELL) | 0;
        let h = (Math.imul(cx, 0x9e3779b1) ^ Math.imul(cy, 0x85ebca77)) & mask;
        let s = slotOf[h] ?? -1;
        while (s >= 0 && (keyX[h] !== cx || keyY[h] !== cy)) {
          h = (h + 1) & mask;
          s = slotOf[h] ?? -1;
        }
        if (s < 0) {
          s = lists++;
          slotOf[h] = s;
          keyX[h] = cx;
          keyY[h] = cy;
          minX[s] = x;
          maxX[s] = x;
          minY[s] = y;
          maxY[s] = y;
        } else {
          if (x < (minX[s] ?? 0)) minX[s] = x;
          if (x > (maxX[s] ?? 0)) maxX[s] = x;
          if (y < (minY[s] ?? 0)) minY[s] = y;
          if (y > (maxY[s] ?? 0)) maxY[s] = y;
        }
        rockSlot[i] = s;
      }
      while (rocks.length < lists) rocks.push(createRockList());
      const { avoid, rock, flock } = ctx.tuning;
      const padPx =
        avoidReach(avoid, flock.maxSpeed) +
        avoid.clearance +
        rock.contactMargin +
        flock.maxSpeed * ctx.dt;
      const padRadii = Math.max(0, rock.pullRange - 1);
      for (let s = 0; s < lists; s++) {
        const list = rocks[s];
        if (!list) continue;
        field.gather(
          state.seed,
          ctx.tuning.field,
          minX[s] ?? 0,
          minY[s] ?? 0,
          maxX[s] ?? 0,
          maxY[s] ?? 0,
          padPx,
          padRadii,
          list,
        );
      }
    },
  };
}

export const field: SimSystem = createField();
