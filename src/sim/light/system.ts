import type { Tuning } from '../../config/tuning';
import type { Command } from '../commands';
import { EventType, NO_ID } from '../events';
import { GONE, LIGHT_MAX, type SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { lightContract } from './contract';

type LightCommand = Extract<Command, { t: 'debugLight' }>;

/**
 * Changes spark `i`'s light by `amount`, kept within 0 to `LIGHT_MAX`. A loss never takes your
 * spark below `light.youMin` (LGT-08, DEC-0084), nor lower if it already is. Any other spark
 * whose light reaches 0 goes out: `SparkOut` tells Groups, which takes it out of play next step
 * (LGT-04, DEC-0089). A spark already gone is left alone.
 */
function change(
  state: SimState,
  i: number,
  amount: number,
  light: Tuning['light'],
  ctx: Pick<StepContext, 'emit'>,
  /** The planet that hit it, or NO_ID. */
  rock: number,
): void {
  if (i < 0 || i >= state.sparkCount || state.group[i] === GONE) return;
  const before = state.light[i] ?? LIGHT_MAX;
  let after = Math.min(LIGHT_MAX, Math.max(0, before + amount));
  if (i === state.leader && after < before) after = Math.max(after, Math.min(before, light.youMin));
  state.light[i] = after;
  if (before > 0 && after <= 0 && i !== state.leader) {
    ctx.emit(EventType.SparkOut, i, rock, 0);
  }
}

/**
 * Applies one `debugLight` command (PH2.1, DEC-0086): every spark within `radius` of the point
 * gains `amount` light, `falloff` of it less at the edge. It looks at every spark once per
 * command, not per step: a debug press, so it is not held to DEC-0079's per-step rule.
 */
export function applyLightCommand(
  state: SimState,
  command: LightCommand,
  light: Tuning['light'],
  ctx: Pick<StepContext, 'emit'>,
): void {
  const { posX, posY } = state;
  const radius = Math.max(0, command.radius);
  const falloff = Math.min(1, Math.max(0, command.falloff));
  const reach = radius * radius;
  for (let i = 0; i < state.sparkCount; i++) {
    const dx = (posX[i] ?? 0) - command.x;
    const dy = (posY[i] ?? 0) - command.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > reach) continue;
    const edge = radius > 0 ? Math.sqrt(d2) / radius : 0;
    change(state, i, command.amount * (1 - falloff * edge), light, ctx, NO_ID);
  }
}

/**
 * Light (PH2.1, PH2.2, PH2.4): each spark's light. It applies the `LightDelta` requests of this
 * step's hits (Impact, LGT-03) and healing (Healing, LGT-10) and the debug `debugLight` command,
 * and puts out a spark whose light reaches 0 (LGT-04). Its cost grows with requests, never with
 * the world (DEC-0079).
 */
export function createLight(): SimSystem {
  return {
    contract: lightContract,
    step(state, ctx) {
      const light = ctx.tuning.light;
      const { events } = ctx;
      while (events.next()) {
        if (events.type !== EventType.LightDelta) continue;
        change(state, events.sparkId, events.value, light, ctx, events.rockId);
      }
      for (const command of ctx.commands) {
        if (command.t === 'debugLight') applyLightCommand(state, command, light, ctx);
      }
    },
  };
}

export const light: SimSystem = createLight();
