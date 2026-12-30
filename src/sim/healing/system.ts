import { EventType, NO_ID } from '../events';
import { lightLimit, outOfPlay } from '../state';
import type { SimSystem } from '../system';
import { BeaconSites, litAt } from '../beacons/sites';
import { healingContract } from './contract';
import { homeLight } from '../home/ring';
import { healModelFor, type HealAt, type HealModel } from './model';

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
 * (MOD-02). Healing runs only while the game runs (LGT-11, NO-06). Whether a spark is in a lit
 * beacon's light (PH4.3, WLD-11) is looked up in the nine beacon cells round it; whether it is in
 * home's light (PH4.4, DEC-0122), once home is settled, is its distance from home.
 *
 * Its cost per step is a share of the spark count, never the world's size (DEC-0079).
 */
export function createHealing(chosen?: HealModel): SimSystem {
  const sites = new BeaconSites();
  const at: HealAt = { home: false, beacon: false };
  return {
    contract: healingContract,
    step(state, ctx) {
      const { heal, field, beacons, sight } = ctx.tuning;
      const model = chosen ?? healModelFor(heal);
      const reach = homeLight(state.home, sight, field);
      const reach2 = reach * reach;
      const hx = field.startPlanetX;
      const hy = field.startPlanetY;
      const slices = Math.max(1, Math.round(HEAL_EVERY / ctx.dt));
      const stretch = slices * ctx.dt;
      const { posX, posY, group, light } = state;
      const n = state.sparkCount;
      // Healing fills up to the limit (DEC-0132).
      const limit = lightLimit(ctx.tuning);
      for (let i = state.tick % slices; i < n; i += slices) {
        if (outOfPlay(group[i] ?? 0)) continue;
        const now = light[i] ?? limit;
        if (now >= limit) continue;
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        at.beacon = litAt(sites, state, beacons, field, x, y);
        at.home = reach > 0 && (x - hx) * (x - hx) + (y - hy) * (y - hy) < reach2;
        const rate = model.rate(heal, at);
        if (!(rate > 0)) continue;
        ctx.emit(EventType.LightDelta, i, NO_ID, Math.min(rate * stretch, limit - now));
      }
    },
  };
}

export const healing: SimSystem = createHealing();
