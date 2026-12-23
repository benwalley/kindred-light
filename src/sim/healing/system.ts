import { EventType, NO_ID } from '../events';
import { GONE, LIGHT_MAX } from '../state';
import type { SimSystem } from '../system';
import { healingContract } from './contract';
import { healModelFor, type HealModel } from './model';

/**
 * Each spark is looked at once in this many seconds, a share of the sparks each step, and
 * healed for the whole stretch. A technical size, not a feel number: the drawn light eases to
 * the sim's (`light.showEase`), so healing looks smooth however it is sliced.
 */
export const HEAL_EVERY = 0.25;

/**
 * Healing (PH2.4, LGT-10, DEC-0095). Each step it takes one slice of the sparks (every
 * `HEAL_EVERY` s each spark has one turn): for each spark in play and short of full light, the
 * model (`heal.model`, MOD-03) says how fast it heals where it is, and a `LightDelta` request
 * asks Light for that rate times the stretch, never past full. Light alone changes light
 * (MOD-02). Healing runs only while the game runs (LGT-11, NO-06).
 *
 * Its cost per step is a share of the spark count, never the world's size (DEC-0079).
 */
export function createHealing(chosen?: HealModel): SimSystem {
  return {
    contract: healingContract,
    step(state, ctx) {
      const { heal, field } = ctx.tuning;
      const model = chosen ?? healModelFor(heal);
      const slices = Math.max(1, Math.round(HEAL_EVERY / ctx.dt));
      const stretch = slices * ctx.dt;
      const { posX, posY, group, light } = state;
      const n = state.sparkCount;
      for (let i = state.tick % slices; i < n; i += slices) {
        if (group[i] === GONE) continue;
        const now = light[i] ?? LIGHT_MAX;
        if (now >= LIGHT_MAX) continue;
        const rate = model.rate(posX[i] ?? 0, posY[i] ?? 0, heal, field);
        if (!(rate > 0)) continue;
        ctx.emit(EventType.LightDelta, i, NO_ID, Math.min(rate * stretch, LIGHT_MAX - now));
      }
    },
  };
}

export const healing: SimSystem = createHealing();
