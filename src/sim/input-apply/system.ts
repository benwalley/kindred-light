import { EventType } from '../events';
import { clearOfRocks, createRockList, RockField } from '../rocks';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { inputApplyContract } from './contract';

/**
 * Input apply (PH1.7, PH1.9), taking this tick's commands in the order they were given:
 *
 * - `thrust` adds its strength (clamped to 0..1) along its angle to the step's pushes, which
 *   Steering turns into a small kick to the leader's speed (DEC-0080), and puts the group back in Lead. The `Thrust` event names the
 *   leader that was pushed and carries the strength, for the push ring (and sound, later).
 * - `brake` starts or ends braking in Lead (a finger held still, CTL-21, DEC-0082); in Send it
 *   is ignored. Steering does the braking.
 * - `send` with no group, or group 0, sends your whole group, you in it, to its point (CTL-15,
 *   FLK-81). A point on or near a planet becomes one `send.planetClearance` clear of its
 *   surface, so the group mills beside it (DEC-0044). A send that names another group is the
 *   Groups system's (PH1.12, DEC-0068).
 * - `stop` naming group 0 stops your group where it is if it was sent somewhere (DEC-0072):
 *   it holds, as after a switch to Send. Other groups' stops are the Groups system's.
 * - `mode` is the player switching (CTL-13, DEC-0043): to Send, the group holds where it is
 *   until it is sent; to Lead, it coasts on as it was going.
 *
 * Commands that make no sense (no strength, a point or angle that isn't a number) are ignored.
 */
export function createInputApply(): SimSystem {
  const field = new RockField();
  const near = createRockList(4);
  const point = { x: 0, y: 0 };
  return {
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
          if ((command.group ?? 0) !== 0) continue;
          if (!Number.isFinite(command.x) || !Number.isFinite(command.y)) continue;
          const clearance = ctx.tuning.send.planetClearance;
          const { x, y } = command;
          field.gather(state.seed, ctx.tuning.field, x, y, x, y, clearance, 0, near);
          clearOfRocks(x, y, near, clearance, point);
          order.kind = 'goto';
          order.x = point.x;
          order.y = point.y;
        } else if (command.t === 'stop') {
          // Your group, stopped on its way: it brakes to a stop where it is (DEC-0072).
          if (command.group === 0 && order.kind === 'goto') order.kind = 'hold';
        } else if (command.t === 'brake') {
          state.braking = command.on === true && order.kind === 'lead';
        } else if (command.t === 'mode') {
          // Switching ends braking: Send brakes on its own (DEC-0046).
          state.braking = false;
          if (command.mode === 'lead') order.kind = 'lead';
          else if (command.mode === 'send') order.kind = 'hold';
        }
      }
    },
  };
}

export const inputApply: SimSystem = createInputApply();
