import { turnPull } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { grabContract } from './contract';

/** How strongly PH1.1 holds every spark: fully (the `uniform` grab, simulation.md). */
export const PH1_1_HELD = 1;

export const grab: SimSystem = {
  contract: grabContract,
  step(state: SimState, ctx) {
    const { command, gravX, gravY } = state;
    const rate = ctx.tuning.grab.pullRate * PH1_1_HELD;
    for (let i = 0; i < state.sparkCount; i++) {
      turnPull(gravX, gravY, i, command.gravX, command.gravY, rate, ctx.dt);
    }
  },
};
