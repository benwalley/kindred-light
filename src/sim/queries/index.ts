import type { Tuning } from '../../config/tuning';
import { createHeadingPredictor, type HeadingPath } from '../heading';
import type { SimState } from '../state';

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
  /** The heading line (UI-003): where the leader coasts with no more pushes. See sim/heading.ts. */
  headingPath(path: HeadingPath): void;
}

export interface SparkArrays {
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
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
}

export function createLeaderSummary(): LeaderSummary {
  return { index: -1, x: 0, y: 0, velX: 0, velY: 0, speed: 0 };
}

export function createQueries(
  state: Readonly<SimState>,
  tuning: Tuning,
  activeSystems: () => readonly string[],
): SimQueries {
  const heading = createHeadingPredictor(state, tuning);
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
        out.x = out.y = out.velX = out.velY = out.speed = 0;
        return out;
      }
      out.index = i;
      out.x = state.posX[i] ?? 0;
      out.y = state.posY[i] ?? 0;
      out.velX = state.velX[i] ?? 0;
      out.velY = state.velY[i] ?? 0;
      out.speed = Math.hypot(out.velX, out.velY);
      return out;
    },
    headingPath: (path) => heading.predict(path),
  };
}
