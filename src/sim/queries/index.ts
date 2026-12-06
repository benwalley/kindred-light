import type { Tuning } from '../../config/tuning';
import type { SimState } from '../state';

/**
 * Read-only views of the simulation for render, UI and debug tools (MOD-06, TEC-02). Code
 * outside src/sim reads through these, never the raw state, so the data layout can change
 * without touching the renderer or the Journal.
 *
 * Queries arrive with the state they read: the flock's centre, spark cards, colony summaries
 * and the renderer's fast path for spark arrays come with the systems that own that state.
 */
export interface SimQueries {
  /** Steps since the world began. */
  getTick(): number;
  /** Simulated seconds since the world began. */
  getSimSeconds(): number;
  /** Names of the systems that currently run, in step order. */
  getActiveSystems(): readonly string[];
}

export function createQueries(
  state: Readonly<SimState>,
  tuning: Tuning,
  activeSystems: () => readonly string[],
): SimQueries {
  return {
    getTick: () => state.tick,
    getSimSeconds: () => state.tick / tuning.sim.hz,
    getActiveSystems: activeSystems,
  };
}
