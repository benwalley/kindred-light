import type { Tuning } from '../../config/tuning';
import type { Command } from '../commands';
import { LIGHT_MAX, type SimState } from '../state';
import type { SimSystem } from '../system';
import { lightContract } from './contract';

type LightCommand = Extract<Command, { t: 'debugLight' }>;

/**
 * Applies one `debugLight` command (PH2.1, DEC-0086): every spark within `radius` of the point
 * gains `amount` light, `falloff` of it less at the edge, kept within 0 to `LIGHT_MAX`. A loss
 * never takes your spark below `light.youMin` (OQ-30, DEC-0084), nor lower if it already is.
 * Followers can reach 0 but don't go out until PH2.2. It looks at every spark once per command,
 * not per step: a debug press, so it is not held to DEC-0079's per-step rule.
 */
export function applyLightCommand(
  state: SimState,
  command: LightCommand,
  light: Tuning['light'],
): void {
  const { posX, posY, leader } = state;
  const radius = Math.max(0, command.radius);
  const falloff = Math.min(1, Math.max(0, command.falloff));
  const reach = radius * radius;
  for (let i = 0; i < state.sparkCount; i++) {
    const dx = (posX[i] ?? 0) - command.x;
    const dy = (posY[i] ?? 0) - command.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > reach) continue;
    const edge = radius > 0 ? Math.sqrt(d2) / radius : 0;
    const before = state.light[i] ?? LIGHT_MAX;
    let after = before + command.amount * (1 - falloff * edge);
    after = Math.min(LIGHT_MAX, Math.max(0, after));
    if (i === leader && after < before) after = Math.max(after, Math.min(before, light.youMin));
    state.light[i] = after;
  }
}

/** Light (PH2.1): each spark's light, changed only by the debug command for now. */
export function createLight(): SimSystem {
  return {
    contract: lightContract,
    step(state, ctx) {
      for (const command of ctx.commands) {
        if (command.t === 'debugLight') applyLightCommand(state, command, ctx.tuning.light);
      }
    },
  };
}

export const light: SimSystem = createLight();
