import type { Tuning } from '../../config/tuning';
import type { Command } from '../commands';
import { EventType, NO_ID } from '../events';
import { LIGHT_MAX, outOfPlay, type SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { lightContract } from './contract';
import { spendModelFor, type SpendModel } from './spend';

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
  if (i < 0 || i >= state.sparkCount || outOfPlay(state.group[i] ?? 0)) return;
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
 * Each spark is offered the pool once in this many seconds, a share of the sparks each step, as
 * Healing slices them (`HEAL_EVERY`). A technical size, not a feel number.
 */
export const SPEND_EVERY = 0.25;

/**
 * Light (PH2.1, PH2.2, PH2.4, PH2.5): each spark's light and the pool of gathered light. It
 * applies the `LightDelta` requests of this step's hits (Impact, LGT-03) and healing (Healing,
 * LGT-10) and the debug `debugLight` command, and puts out a spark whose light reaches 0
 * (LGT-04). It adds each gathered mote's light to the pool (`MoteTaken`, LGT-13), then, while the
 * pool holds light, offers it to one slice of the sparks (each has a turn every `SPEND_EVERY`):
 * the spending model (`motes.spend`, MOD-03) says how much each hurt spark gets (LGT-15).
 * While Beacons asks for light (`BeaconFeed`, PH4.3), the pool goes to the beacon first, as much
 * as it holds, and nothing goes to hurt sparks that step; `BeaconFed` says what went.
 *
 * How it scales (DEC-0079): requests, beacon feeds and gathered motes as they come, and with light in the pool
 * a share of the spark count a step; never the world's size.
 */
export function createLight(chosen?: SpendModel): SimSystem {
  return {
    contract: lightContract,
    step(state, ctx) {
      const light = ctx.tuning.light;
      const { events } = ctx;
      let feeding = false;
      while (events.next()) {
        if (events.type === EventType.MoteTaken) {
          if (events.value > 0) state.pool += events.value;
          continue;
        }
        if (events.type === EventType.BeaconFeed) {
          // While you feed a beacon, the pool goes to it, not to hurt sparks (LGT-15, PH4.3).
          feeding = true;
          const give = Math.min(Math.max(0, events.value), state.pool);
          if (!(give > 0)) continue;
          state.pool = Math.max(0, state.pool - give);
          ctx.emit(EventType.BeaconFed, events.sparkId, events.rockId, give);
          continue;
        }
        if (events.type !== EventType.LightDelta) continue;
        change(state, events.sparkId, events.value, light, ctx, events.rockId);
      }
      for (const command of ctx.commands) {
        if (command.t === 'debugLight') applyLightCommand(state, command, light, ctx);
        else if (command.t === 'debugPool') state.pool = Math.max(0, state.pool + command.amount);
      }
      if (state.pool > 0 && !feeding) spend(state, chosen ?? spendModelFor(ctx.tuning.motes), ctx);
    },
  };
}

/** Offers the pool to this step's slice of the sparks (LGT-15). Nothing is lost or made. */
function spend(state: SimState, model: SpendModel, ctx: StepContext): void {
  const slices = Math.max(1, Math.round(SPEND_EVERY / ctx.dt));
  const stretch = slices * ctx.dt;
  const { motes } = ctx.tuning;
  const { group, light } = state;
  const n = state.sparkCount;
  for (let i = state.tick % slices; i < n && state.pool > 0; i += slices) {
    if (outOfPlay(group[i] ?? 0)) continue;
    const now = light[i] ?? LIGHT_MAX;
    const missing = LIGHT_MAX - now;
    if (!(missing > 0)) continue;
    const give = Math.min(model.give(missing, state.pool, motes, stretch), missing, state.pool);
    if (!(give > 0)) continue;
    light[i] = now + give;
    state.pool = Math.max(0, state.pool - give);
  }
}

export const light: SimSystem = createLight();
