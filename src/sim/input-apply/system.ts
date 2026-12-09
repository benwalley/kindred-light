import { EventType } from '../events';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { inputApplyContract } from './contract';

/**
 * Input apply (PH1.7). Each `thrust` adds its strength (clamped to 0..1) along its angle to
 * the step's pushes; Steering turns them into speed. The `Thrust` event names the leader that
 * was pushed and carries the strength, for the push ring (and sound, later).
 */
export const inputApply: SimSystem = {
  contract: inputApplyContract,
  step(state: SimState, ctx) {
    const thrust = state.thrust;
    thrust.x = 0;
    thrust.y = 0;
    const { commands } = ctx;
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i];
      if (command?.t !== 'thrust') continue;
      const strength = Math.min(1, Math.max(0, command.strength));
      if (!(strength > 0) || !Number.isFinite(command.angle)) continue;
      thrust.x += Math.cos(command.angle) * strength;
      thrust.y += Math.sin(command.angle) * strength;
      ctx.emit(EventType.Thrust, state.leader, undefined, strength);
    }
  },
};
