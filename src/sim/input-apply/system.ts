import { EventType } from '../events';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { inputApplyContract } from './contract';

/**
 * Input apply (PH1.7, PH1.9), taking this tick's commands in the order they were given:
 *
 * - `thrust` adds its strength (clamped to 0..1) along its angle to the step's pushes, which
 *   Steering turns into speed, and puts the group back in Lead. The `Thrust` event names the
 *   leader that was pushed and carries the strength, for the push ring (and sound, later).
 * - `send` sends the group to its point (CTL-15, FLK-81).
 * - `mode` is the player switching (CTL-13, DEC-0043): to Send, the group holds where it is
 *   until it is sent; to Lead, it coasts on as it was going.
 *
 * Commands that make no sense (no strength, a point or angle that isn't a number) are ignored.
 */
export const inputApply: SimSystem = {
  contract: inputApplyContract,
  step(state: SimState, ctx) {
    const { thrust, order } = state;
    thrust.x = 0;
    thrust.y = 0;
    const { commands } = ctx;
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i];
      if (!command) continue;
      if (command.t === 'thrust') {
        const strength = Math.min(1, Math.max(0, command.strength));
        if (!(strength > 0) || !Number.isFinite(command.angle)) continue;
        thrust.x += Math.cos(command.angle) * strength;
        thrust.y += Math.sin(command.angle) * strength;
        order.kind = 'lead';
        ctx.emit(EventType.Thrust, state.leader, undefined, strength);
      } else if (command.t === 'send') {
        if (!Number.isFinite(command.x) || !Number.isFinite(command.y)) continue;
        order.kind = 'goto';
        order.x = command.x;
        order.y = command.y;
      } else if (command.t === 'mode') {
        if (command.mode === 'lead') order.kind = 'lead';
        else if (command.mode === 'send') order.kind = 'hold';
      }
    }
  },
};
