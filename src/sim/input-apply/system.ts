import { EventType, NO_ID } from '../events';
import { swipeGravity, type Vec } from '../motion';
import type { SimState } from '../state';
import type { SimSystem } from '../system';
import { inputApplyContract } from './contract';

const gravity: Vec = { x: 0, y: 0 };

/**
 * Input apply (PH1.1). `GravityChanged` carries the swipe strength as its value: 0 for a
 * float, up to 1 for a full-strength swipe.
 */
export const inputApply: SimSystem = {
  contract: inputApplyContract,
  step(state: SimState, ctx) {
    const { commands } = ctx;
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i];
      if (!command) continue;
      let strength = 0;
      if (command.t === 'setGravity') {
        strength = Math.min(1, Math.max(0, command.strength));
        swipeGravity(command.angle, strength, ctx.tuning.gravity.full, gravity);
      } else if (command.t === 'float') {
        gravity.x = 0;
        gravity.y = 0;
      } else {
        continue;
      }
      const target = state.command;
      target.gravX = gravity.x;
      target.gravY = gravity.y;
      target.x = command.x;
      target.y = command.y;
      target.reach = command.reach;
      target.tick = ctx.tick;
      ctx.emit(EventType.GravityChanged, NO_ID, NO_ID, strength);
    }
  },
};
