import type { Command } from '../commands';
import { EventType, NO_ID } from '../events';
import { lightLimit, outOfPlay, type SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { lightContract } from './contract';
import { giveLight, spreadLight } from './spread';

type LightCommand = Extract<Command, { t: 'debugLight' }>;

/**
 * Changes spark `i`'s light by `amount`, kept within 0 and `limit` (DEC-0132). Any spark whose
 * light reaches 0 goes out, a group's leader too (DEC-0131: no spark is you; was LGT-08,
 * DEC-0084): `SparkOut` tells Groups, which takes it out of play next step (LGT-04, DEC-0089). A
 * spark already gone is left alone.
 */
function change(
  state: SimState,
  i: number,
  amount: number,
  limit: number,
  ctx: Pick<StepContext, 'emit'>,
  /** The planet that hit it, or NO_ID. */
  rock: number,
): void {
  if (i < 0 || i >= state.sparkCount || outOfPlay(state.group[i] ?? 0)) return;
  const before = state.light[i] ?? limit;
  const after = Math.min(limit, Math.max(0, before + amount));
  state.light[i] = after;
  if (before > 0 && after <= 0) {
    ctx.emit(EventType.SparkOut, i, rock, 0);
  }
}

/**
 * Applies one `debugLight` command (PH2.1, DEC-0086): every spark within `radius` of the point
 * gains `amount` light, `falloff` of it less at the edge, kept within 0 and `limit`. It looks at
 * every spark once per command, not per step: a debug press, so it is not held to DEC-0079's
 * per-step rule.
 */
export function applyLightCommand(
  state: SimState,
  command: LightCommand,
  limit: number,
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
    change(state, i, command.amount * (1 - falloff * edge), limit, ctx, NO_ID);
  }
}

/**
 * Light (PH2.1, PH2.2, PH2.4, PH2.5, DEC-0132): each spark's light, up to the limit
 * (`lightLimit`: `light.limit`, raised by Light crystals). It applies the `LightDelta` requests of
 * this step's hits (Impact, LGT-03) and healing (Healing, LGT-10) and the debug `debugLight`
 * command, and puts out a spark whose light reaches 0 (LGT-04). The light of this step's gathered
 * motes (`MoteTaken`, LGT-13) spreads over every spark in play, the emptiest first, up to the
 * limit (`spreadLight`). A `BeaconFeed` (PH4.3) takes its ask from the sparks of its leader's
 * group, each keeping `light.keep` of the limit (`giveLight`, LGT-15), and `BeaconFed` says what
 * went. There is no pool (DEC-0132).
 *
 * How it scales (DEC-0079): requests as they come; in a step with a gathered mote, the spark
 * arrays sorted once; in a step that feeds a beacon, one pass over the sparks; never the world's
 * size.
 */
export function createLight(): SimSystem {
  let scratch = new Float32Array(0);
  return {
    contract: lightContract,
    step(state, ctx) {
      const { events } = ctx;
      const limit = lightLimit(ctx.tuning);
      let gathered = 0;
      while (events.next()) {
        if (events.type === EventType.MoteTaken) {
          if (events.value > 0) gathered += events.value;
          continue;
        }
        if (events.type === EventType.BeaconFeed) {
          const leader = events.sparkId;
          if (leader < 0 || leader >= state.sparkCount) continue;
          const g = state.group[leader] ?? 0;
          if (outOfPlay(g)) continue;
          const keep = Math.min(1, Math.max(0, ctx.tuning.light.keep)) * limit;
          const given = giveLight(
            state.light,
            state.group,
            state.sparkCount,
            g,
            events.value,
            keep,
          );
          if (given > 0) ctx.emit(EventType.BeaconFed, leader, events.rockId, given);
          continue;
        }
        if (events.type !== EventType.LightDelta) continue;
        change(state, events.sparkId, events.value, limit, ctx, events.rockId);
      }
      for (const command of ctx.commands) {
        if (command.t === 'debugLight') applyLightCommand(state, command, limit, ctx);
      }
      if (gathered > 0) {
        // Room to sort every spark; the arrays grow only when a save loads a bigger flock.
        if (scratch.length < state.light.length) scratch = new Float32Array(state.light.length);
        spreadLight(state.light, state.group, state.sparkCount, gathered, limit, scratch);
      }
    },
  };
}

export const light: SimSystem = createLight();
