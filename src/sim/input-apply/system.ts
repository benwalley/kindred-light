import { EventType } from '../events';
import { flying, ledLeader, type SimState } from '../state';
import type { SimSystem } from '../system';
import { inputApplyContract } from './contract';

/**
 * Input apply (PH1.7, PH1.9), taking this tick's commands in the order they were given:
 *
 * - `thrust` adds its strength (clamped to 0..1) along its angle to the step's pushes, which
 *   Steering turns into a small kick to the speed of the leader of the group you fly (DEC-0080,
 *   DEC-0131). The `Thrust` event names that leader and carries the strength, for the push ring
 *   (and sound, later). Groups puts the group back in Lead.
 * - `brake` starts or ends braking in Lead (a finger held still, CTL-21, DEC-0082); in Send it
 *   is ignored. Steering does the braking.
 * - `mode` (the player switching, CTL-13) ends braking. Which group is flown, and every
 *   group's order, are the Groups system's (DEC-0131).
 *
 * Commands that make no sense (no strength, an angle that isn't a number) are ignored.
 */
export function createInputApply(): SimSystem {
  return {
    contract: inputApplyContract,
    step(state: SimState, ctx) {
      const { thrust } = state;
      thrust.x = 0;
      thrust.y = 0;
      const { commands } = ctx;
      for (let i = 0; i < commands.length; i++) {
        const command = commands[i];
        if (!command) continue;
        if (command.t === 'thrust') {
          const strength = Math.min(1, Math.max(0, command.strength));
          if (!(strength > 0) || !Number.isFinite(command.angle)) continue;
          const leader = ledLeader(state);
          if (leader < 0) continue;
          thrust.x += Math.cos(command.angle) * strength;
          thrust.y += Math.sin(command.angle) * strength;
          ctx.emit(EventType.Thrust, leader, undefined, strength);
        } else if (command.t === 'brake') {
          state.braking = command.on === true && flying(state);
        } else if (command.t === 'mode') {
          // Switching ends braking: Send brakes on its own (DEC-0046).
          state.braking = false;
        }
      }
    },
  };
}

export const inputApply: SimSystem = createInputApply();
