import type { Tuning } from '../../config/tuning';
import { createHeadingPredictor, type HeadingPath } from '../heading';
import { RockField, type RockList } from '../rocks';
import type { OrderKind, SimState } from '../state';
import { len } from '../vec';

/**
 * Read-only views of the simulation for render, UI and debug tools (MOD-06, TEC-02). Code
 * outside src/sim reads through these, never the raw state, so the data layout can change
 * without touching the renderer or the Journal.
 *
 * Queries arrive with the state they read. Group summaries, spark cards and colony summaries
 * come with the systems that own that state.
 */
export interface SimQueries {
  /** Steps since the world began. */
  getTick(): number;
  /** Simulated seconds since the world began. */
  getSimSeconds(): number;
  /** Names of the systems that currently run, in step order. */
  getActiveSystems(): readonly string[];
  /** Sparks in use. */
  getSparkCount(): number;
  /**
   * The renderer's fast path to the spark arrays (MOD-06): the live arrays, valid up to
   * `getSparkCount()`. Read only; render code reaches them through one adapter
   * (render/flock-view.ts).
   */
  getSparkArrays(): SparkArrays;
  /** The leader spark you fly (DEC-0036), written into `out`. */
  getLeader(out: LeaderSummary): LeaderSummary;
  /** The heading line (UI-003): where the leader goes with no more commands. See sim/heading.ts. */
  headingPath(path: HeadingPath): void;
  /** What the leader's group is doing, Lead or Send (DEC-0043), written into `out`. */
  getOrder(out: OrderSummary): OrderSummary;
  /**
   * The planets whose disc, widened by `padRadii` × its radius (a halo, say), overlaps the box
   * from (`minX`, `minY`) to (`maxX`, `maxY`), written into `out` (PH1.10). Planets come from
   * the world seed, so this works anywhere, near the flock or not. Allocates only to grow `out`.
   */
  getRocks(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    padRadii: number,
    out: RockList,
  ): RockList;
}

export interface SparkArrays {
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  /** Each spark's heading, rad, and turn rate, rad/s, for light waves (FLK-31, FLK-32). */
  readonly heading: Float32Array;
  readonly turnRate: Float32Array;
  /** Each spark's stream factor, 0 to 1, and how fast its direction bends, rad/s (FLK-60, FLK-63). */
  readonly streamFactor: Float32Array;
  readonly bendRate: Float32Array;
  /** Neighbours packed close round each spark (FLK-64). */
  readonly density: Float32Array;
  /** Each spark's depth, -1 far to 1 near, for size and brightness (DEC-0048, DEC-0056). */
  readonly depth: Float32Array;
}

export interface LeaderSummary {
  /** Spark index, or -1 when there is no leader. */
  index: number;
  /** Position, world px. */
  x: number;
  y: number;
  /** Velocity, px/s. */
  velX: number;
  velY: number;
  /** Speed, px/s. */
  speed: number;
  /** Speed the engine has still to add from pushes, px/s (DEC-0046); 0 outside Lead. */
  burnX: number;
  burnY: number;
}

export function createLeaderSummary(): LeaderSummary {
  return { index: -1, x: 0, y: 0, velX: 0, velY: 0, speed: 0, burnX: 0, burnY: 0 };
}

export interface OrderSummary {
  /** `lead`, `hold` (just switched to Send) or `goto` (sent somewhere). */
  kind: OrderKind;
  /** Where the group was sent, world px (`goto` only). */
  x: number;
  y: number;
  /** Sent, and the leader is within `send.arriveRadius` of the point: it is milling there. */
  arrived: boolean;
}

export function createOrderSummary(): OrderSummary {
  return { kind: 'lead', x: 0, y: 0, arrived: false };
}

export function createQueries(
  state: Readonly<SimState>,
  tuning: Tuning,
  activeSystems: () => readonly string[],
): SimQueries {
  const heading = createHeadingPredictor(state, tuning);
  const field = new RockField();
  return {
    getTick: () => state.tick,
    getSimSeconds: () => state.tick / tuning.sim.hz,
    getActiveSystems: activeSystems,
    getSparkCount: () => state.sparkCount,
    // The state's arrays are replaced only when it grows (not yet), so this stays current.
    getSparkArrays: () => state,
    getLeader(out) {
      const i = state.leader;
      if (i < 0 || i >= state.sparkCount) {
        out.index = -1;
        out.x = out.y = out.velX = out.velY = out.speed = out.burnX = out.burnY = 0;
        return out;
      }
      out.index = i;
      out.x = state.posX[i] ?? 0;
      out.y = state.posY[i] ?? 0;
      out.velX = state.velX[i] ?? 0;
      out.velY = state.velY[i] ?? 0;
      out.speed = len(out.velX, out.velY);
      out.burnX = state.burn.x;
      out.burnY = state.burn.y;
      return out;
    },
    headingPath: (path) => heading.predict(path),
    getOrder(out) {
      const { order, leader } = state;
      out.kind = order.kind;
      out.x = order.x;
      out.y = order.y;
      out.arrived = false;
      if (order.kind === 'goto' && leader >= 0 && leader < state.sparkCount) {
        const dx = order.x - (state.posX[leader] ?? 0);
        const dy = order.y - (state.posY[leader] ?? 0);
        out.arrived = len(dx, dy) < tuning.send.arriveRadius;
      }
      return out;
    },
    getRocks: (minX, minY, maxX, maxY, padRadii, out) =>
      field.gather(state.seed, tuning.field, minX, minY, maxX, maxY, 0, padRadii, out),
  };
}
