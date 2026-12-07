import type { Tuning } from '../../config/tuning';
import { createPreviewer, type PreviewPath } from '../preview';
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
  /** The flock's centre, mean velocity, mean own pull and radius, written into `out`. */
  getFlockSummary(out: FlockSummary): FlockSummary;
  /** The honest preview (FLK-50): see sim/preview.ts. */
  previewPath(angle: number, strength: number, path: PreviewPath): void;
}

export interface SparkArrays {
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly gravX: Float32Array;
  readonly gravY: Float32Array;
}

export interface FlockSummary {
  /** Mean position, world px. */
  x: number;
  y: number;
  /** Mean velocity, px/s. */
  velX: number;
  velY: number;
  /** Mean own pull, px/s² (FLK-43). */
  pullX: number;
  pullY: number;
  /** Farthest spark from the centre, px. */
  radius: number;
}

export function createFlockSummary(): FlockSummary {
  return { x: 0, y: 0, velX: 0, velY: 0, pullX: 0, pullY: 0, radius: 0 };
}

export function createQueries(
  state: Readonly<SimState>,
  tuning: Tuning,
  activeSystems: () => readonly string[],
): SimQueries {
  const previewer = createPreviewer(state, tuning);
  return {
    getTick: () => state.tick,
    getSimSeconds: () => state.tick / tuning.sim.hz,
    getActiveSystems: activeSystems,
    getSparkCount: () => state.sparkCount,
    // The state's arrays are replaced only when it grows (not yet), so this stays current.
    getSparkArrays: () => state,
    getFlockSummary(out) {
      const n = state.sparkCount;
      out.x = out.y = out.velX = out.velY = out.pullX = out.pullY = out.radius = 0;
      if (n === 0) return out;
      for (let i = 0; i < n; i++) {
        out.x += state.posX[i] ?? 0;
        out.y += state.posY[i] ?? 0;
        out.velX += state.velX[i] ?? 0;
        out.velY += state.velY[i] ?? 0;
        out.pullX += state.gravX[i] ?? 0;
        out.pullY += state.gravY[i] ?? 0;
      }
      out.x /= n;
      out.y /= n;
      out.velX /= n;
      out.velY /= n;
      out.pullX /= n;
      out.pullY /= n;
      for (let i = 0; i < n; i++) {
        const d = Math.hypot((state.posX[i] ?? 0) - out.x, (state.posY[i] ?? 0) - out.y);
        if (d > out.radius) out.radius = d;
      }
      return out;
    },
    previewPath: (angle, strength, path) => previewer.predict(angle, strength, path),
  };
}
