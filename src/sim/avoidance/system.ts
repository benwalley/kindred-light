import type { Tuning } from '../../config/tuning';
import type { Vec } from '../motion';
import { flowsRound, NO_ROCKS } from '../rocks';
import { flying, ledLeader, type SimState } from '../state';
import type { SimSystem } from '../system';
import { avoidanceContract } from './contract';
import { flowModel } from './flow';
import { lookAheadModel } from './look-ahead';
import type { AvoidanceModel } from './model';

/** Avoidance models by id (MOD-03). */
export const AVOIDANCE_MODELS: Readonly<Record<string, AvoidanceModel>> = {
  [lookAheadModel.id]: lookAheadModel,
  [flowModel.id]: flowModel,
};

/**
 * `avoid.model` picks how sparks get round planets (DEC-0071): 0 `lookAhead` (turn away and
 * brake, UI-003), 1 `flow` (bend along, speed kept, UI-008; the default). The heading line uses
 * it too, so it shows the same flight.
 */
export function avoidanceFor(avoid: Tuning['avoid']): AvoidanceModel {
  return flowsRound(avoid) ? flowModel : lookAheadModel;
}

/**
 * Avoidance (PH1.10) with the given model, or, with none, the one `avoid.model` picks each step
 * (`avoidanceFor`): every spark's turn away from planets this step. The leader turns only in
 * Send; in Lead its entry is 0 (UI-003: you fly it yourself).
 */
export function createAvoidance(chosen?: AvoidanceModel): SimSystem {
  const out: Vec = { x: 0, y: 0 };
  return {
    contract: avoidanceContract,
    step(state: SimState, ctx) {
      const { posX, posY, velX, velY, avoidX, avoidY, rocks: rocksOf, rockSlot } = state;
      const n = state.sparkCount;
      const avoid = ctx.tuning.avoid;
      // The leader of the group you fly in Lead flies by your pushes alone (DEC-0131).
      const leader = flying(state) ? ledLeader(state) : -1;
      const model = chosen ?? avoidanceFor(avoid);
      for (let i = 0; i < n; i++) {
        const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
        if (rocks.count === 0 || i === leader) {
          avoidX[i] = 0;
          avoidY[i] = 0;
          continue;
        }
        model.steer(posX[i] ?? 0, posY[i] ?? 0, velX[i] ?? 0, velY[i] ?? 0, rocks, avoid, out);
        avoidX[i] = out.x;
        avoidY[i] = out.y;
      }
    },
  };
}

export const avoidance: SimSystem = createAvoidance();
