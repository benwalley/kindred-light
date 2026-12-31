import type { SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { gloomContract } from './contract';
import { createGloomList, GloomFinder } from './find';

/**
 * The Gloom (PH5.2, GLM-30). Its planets, shades and Held come from the seed (sites.ts); this
 * step only acts on commands:
 *
 * - `debugGloom`: the Gloom planet nearest the point, within `gloom.debugReach` screens, is left
 *   with one shade from now (a `GloomPlanet`), and fills up again from there.
 *
 * How it scales (DEC-0079): nothing per step but its commands. A Gloom planet's shades are
 * worked out from play time when asked (`shadesAt`), and only those that have changed are kept.
 */
export function createGloomSystem(): SimSystem {
  const finder = new GloomFinder();
  const found = createGloomList(16);
  return {
    contract: gloomContract,
    step(state: SimState, ctx: StepContext) {
      for (const command of ctx.commands) {
        if (command.t !== 'debugGloom') continue;
        const { x, y } = command;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        const { tuning } = ctx;
        const reach = Math.max(1, tuning.gloom.debugReach) * Math.max(1, tuning.field.screen);
        finder.nearest(state.seed, tuning, state.gloom, state.tick, x, y, reach, found);
        if (found.count === 0) continue;
        state.gloom.planets.set(found.id[0] ?? 0, { shades: 1, since: state.tick });
      }
    },
  };
}

export const gloomSystem: SimSystem = createGloomSystem();
