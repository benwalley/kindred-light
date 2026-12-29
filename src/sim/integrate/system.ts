import { EventType } from '../events';
import { moveSpark } from '../motion';
import { NO_ROCKS, touchRocks, type Touch } from '../rocks';
import { GONE, type SimState } from '../state';
import type { SimSystem } from '../system';
import { integrateContract } from './contract';

/**
 * Integrate: each spark's accelerations, added in one fixed order (the heading line adds the
 * leader's the same way), move it; then it touches any planet it reached (rocks.ts) and a
 * `Contact` event says how fast it was going into the surface. A spark that went out (`GONE`,
 * DEC-0089) doesn't move.
 */
/**
 * The debug `debugJump` command (PH4.3, DEC-0118): your group moves as it is, so your spark is at
 * (`x`, `y`), every spark of it at rest. A debug press: it looks at every spark once.
 */
function jump(state: SimState, x: number, y: number): void {
  const you = state.leader;
  if (you < 0 || you >= state.sparkCount) return;
  const dx = x - (state.posX[you] ?? 0);
  const dy = y - (state.posY[you] ?? 0);
  for (let i = 0; i < state.sparkCount; i++) {
    if (state.group[i] !== 0) continue;
    state.posX[i] = (state.posX[i] ?? 0) + dx;
    state.posY[i] = (state.posY[i] ?? 0) + dy;
    state.velX[i] = 0;
    state.velY[i] = 0;
  }
}

export function createIntegrate(): SimSystem {
  const touch: Touch = { rock: -1, speed: 0 };
  return {
    contract: integrateContract,
    step(state: SimState, ctx) {
      const { posX, posY, velX, velY, steerX, steerY, avoidX, avoidY } = state;
      const { forceX, forceY, flockX, flockY, rocks: rocksOf, rockSlot, group } = state;
      const maxSpeed = ctx.tuning.flock.maxSpeed;
      const rock = ctx.tuning.rock;
      for (const command of ctx.commands)
        if (command.t === 'debugJump') jump(state, command.x, command.y);
      for (let i = 0; i < state.sparkCount; i++) {
        // A spark that went out stays where it was, still, out of play (DEC-0089).
        if (group[i] === GONE) {
          velX[i] = 0;
          velY[i] = 0;
          continue;
        }
        const ax = (steerX[i] ?? 0) + (avoidX[i] ?? 0) + (forceX[i] ?? 0) + (flockX[i] ?? 0);
        const ay = (steerY[i] ?? 0) + (avoidY[i] ?? 0) + (forceY[i] ?? 0) + (flockY[i] ?? 0);
        moveSpark(posX, posY, velX, velY, i, ax, ay, maxSpeed, ctx.dt);
        const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
        if (rocks.count === 0) continue;
        touchRocks(posX, posY, velX, velY, i, rocks, rock, touch);
        if (touch.rock >= 0) {
          ctx.emit(EventType.Contact, i, rocks.id[touch.rock] ?? 0, touch.speed);
        }
      }
    },
  };
}

export const integrate: SimSystem = createIntegrate();
