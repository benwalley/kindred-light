import type { SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { gloomContract } from './contract';
import { createGloomList, GloomFinder } from './find';
import { FightRules } from './fight';
import { SwarmRules } from './swarms';

/**
 * The Gloom (PH5.2, PH5.3; GLM-30, GLM-35, LGT-30 to LGT-33). Its planets, shades and Held come
 * from the seed (sites.ts); each step, in order:
 *
 * 1. **Commands.** `debugGloom`: the Gloom planet nearest the point, within `gloom.debugReach`
 *    screens, is left with one shade from now (a `GloomPlanet`), and fills up again from there.
 *    `debugSwarm`: the Gloom planet nearest the point sends a swarm after the group you fly.
 * 2. **Swarms** (swarms.ts), every `gloom.swarmEvery` seconds: how long each group has stayed in
 *    one place, and whether a swarm comes for it from a Gloom planet near it (GLM-35).
 * 3. **Targets:** each swarm hunts its group, another near its planet, or goes home.
 * 4. **Moving** (fight.ts): each lock kept or broken; shades in a duel keep moving, hunting ones
 *    pick a spark of their own and head for it, and those going home rejoin their planet's ring.
 * 5. **The fight** (fight.ts): sparks and shades lock within reach and drain each other's light,
 *    both ways (LGT-33); spark losses are asked of Light (`LightDelta`), shades go out here.
 * 6. **Tidying:** a swarm with no shades left frees its slot.
 *
 * How it scales (DEC-0079): a Gloom planet's shades are worked out from play time when asked
 * (`shadesAt`), and only those that have changed are kept. Swarms and shades out have fixed room
 * (`SWARM_ROOM`, `SHADE_ROOM`), so a step costs at most that, never more with the world's size,
 * the distances or play time. Nothing changes while the game is closed (NO-06).
 */
export function createGloomSystem(): SimSystem {
  const finder = new GloomFinder();
  const found = createGloomList(16);
  const swarms = new SwarmRules();
  const fight = new FightRules(swarms);
  return {
    contract: gloomContract,
    step(state: SimState, ctx: StepContext) {
      const { tuning } = ctx;
      for (const command of ctx.commands) {
        const { x, y } = command as { x: number; y: number };
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (command.t === 'debugSwarm') {
          swarms.debug(state, ctx, x, y);
          continue;
        }
        if (command.t !== 'debugGloom') continue;
        const reach = Math.max(1, tuning.gloom.debugReach) * Math.max(1, tuning.field.screen);
        finder.nearest(state.seed, tuning, state.gloom, state.tick, x, y, reach, found);
        if (found.count === 0) continue;
        state.gloom.planets.set(found.id[0] ?? 0, { shades: 1, since: state.tick });
      }
      const every = Math.max(1, Math.round(tuning.gloom.swarmEvery * tuning.sim.hz));
      if (state.tick % every === 0) swarms.consider(state, ctx, every / tuning.sim.hz);
      swarms.target(state, tuning);
      fight.prepare(state, tuning);
      fight.move(state, tuning, ctx.dt);
      fight.fight(state, ctx);
      swarms.count(state);
    },
  };
}

export const gloomSystem: SimSystem = createGloomSystem();
