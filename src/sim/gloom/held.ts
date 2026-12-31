import type { Tuning } from '../../config/tuning';
import type { Command } from '../commands';
import { EventType } from '../events';
import { HeldChoice, outOfPlay, type SimState } from '../state';
import type { StepContext } from '../system';
import { len } from '../vec';
import { createGloomList, GloomFinder } from './find';
import { heldLit } from './status';

/**
 * The Held of a freed planet (PH5.4, GLM-41, GLM-42, DEC-0135, DEC-0152), from its card:
 *
 * - **Leave them** (`held` `leave`): they stay free and dim, brightening by `gloom.heldBrighten`
 *   a minute from now (the card asks only until a choice is made).
 * - **Take it** (`held` `take`): they go out; the planet is yours. Home, earlier in the step,
 *   made it so and budded a third of them as your sparks; here they are marked taken.
 * - **Give them light** (`give`): your sparks in play within `gloom.giveReach` of its surface give
 *   `amount` light between them, the fullest first, each keeping `gloom.giveKeep` (`LightDelta`,
 *   asked of Light, and `HeldGiven` for the motes that fly to them). The Held brighten by what
 *   was given over `gloom.giveWorth` each, and go on brightening as left ones do. How they take
 *   it is built with trust (PH6).
 *
 * How it scales: nothing per step; a `give` looks at every spark once.
 */
export class HeldRules {
  private readonly finder = new GloomFinder();
  private readonly found = createGloomList(8);
  private givers = new Int32Array(0);

  /** Applies one `held` or `give` command. */
  command(state: SimState, ctx: StepContext, command: Command): void {
    if (command.t !== 'held' && command.t !== 'give') return;
    const { tuning } = ctx;
    const planet = state.gloom.planets.get(command.rockId);
    if (!planet?.freed || planet.choice === HeldChoice.taken) return;
    const k = this.lookUp(state, tuning, command.rockId, command.x, command.y);
    if (k < 0) return;
    const held = this.found.held[k] ?? 0;
    if (held <= 0) return;
    const tick = state.tick;
    if (command.t === 'held') {
      if (command.choice === 'take') {
        planet.choice = HeldChoice.taken;
        return;
      }
      if (planet.choice !== HeldChoice.choose) return;
      planet.lit = heldLit(planet, tick, tuning);
      planet.litAt = tick;
      planet.choice = HeldChoice.left;
      return;
    }
    const amount = Math.floor(command.amount);
    if (!(amount > 0)) return;
    const given = this.give(state, ctx, command.rockId, k, amount);
    if (given <= 0) return;
    const lit = heldLit(planet, tick, tuning);
    planet.lit = Math.min(1, lit + given / (held * Math.max(1, tuning.gloom.giveWorth)));
    planet.litAt = tick;
    planet.choice = HeldChoice.given;
  }

  /** Your sparks near the planet in `found[k]` give up to `amount`, the fullest first. */
  private give(state: SimState, ctx: StepContext, id: number, k: number, amount: number): number {
    const g = ctx.tuning.gloom;
    const px = this.found.x[k] ?? 0;
    const py = this.found.y[k] ?? 0;
    const reach = (this.found.r[k] ?? 0) + g.giveReach;
    if (this.givers.length < state.sparkCount) this.givers = new Int32Array(state.posX.length);
    let m = 0;
    for (let i = 0; i < state.sparkCount; i++) {
      if (outOfPlay(state.group[i] ?? 0)) continue;
      if ((state.light[i] ?? 0) <= g.giveKeep) continue;
      if (len((state.posX[i] ?? 0) - px, (state.posY[i] ?? 0) - py) > reach) continue;
      this.givers[m++] = i;
    }
    const list = this.givers.subarray(0, m);
    const light = state.light;
    list.sort((a, b) => (light[b] ?? 0) - (light[a] ?? 0) || a - b);
    let left = amount;
    for (let n = 0; n < m && left > 0; n++) {
      const i = list[n] ?? 0;
      const take = Math.min(left, (light[i] ?? 0) - g.giveKeep);
      if (!(take > 0)) continue;
      left -= take;
      ctx.emit(EventType.LightDelta, i, id, -take);
      ctx.emit(EventType.HeldGiven, i, id, take);
    }
    return amount - left;
  }

  private lookUp(state: SimState, tuning: Tuning, id: number, x: number, y: number): number {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
    const found = this.finder.inBox(
      state.seed,
      tuning,
      state.gloom,
      state.tick,
      x,
      y,
      x,
      y,
      1,
      this.found,
    );
    for (let k = 0; k < found.count; k++) if (found.id[k] === id) return k;
    return -1;
  }
}
