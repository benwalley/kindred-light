import type { SimState } from '../sim/state';
import type { SaveStore } from './store';
import { takeSave, type SaveTracker } from './snapshot';

/**
 * Writes the world as it is played (PH4.5, SAV-04, DEC-0123): every `SAVE_EVERY` ms, and at
 * once when asked (the page is hidden or closing). Call `tick` between steps, so each save is a
 * whole step's state. One write at a time; a write that fails makes the next one whole.
 */

/** How often the world is written while playing, ms (SAV-04). */
export const SAVE_EVERY = 5000;

export interface SaverOptions {
  readonly state: SimState;
  readonly store: SaveStore;
  readonly tracker: SaveTracker;
  /** When the world began, ms since 1970 (display only). */
  readonly created: number;
  readonly isEnabled: (name: string) => boolean;
  /** `sim.hz`, for the play time. */
  readonly hz: number;
  /** Wall time, ms; `Date.now` by default. */
  readonly now?: () => number;
}

export interface SaveReport {
  readonly writes: number;
  readonly failures: number;
  /** Wall time of the last good write, ms, or 0. */
  readonly lastAt: number;
  readonly lastError: string;
  /** The tick the last good write held. */
  readonly lastTick: number;
}

export interface Saver {
  readonly report: SaveReport;
  /** Writes if `SAVE_EVERY` has passed since the last write began. */
  tick(): void;
  /** Writes now (after any write under way); resolves when it is stored. */
  flush(): Promise<void>;
  /** Stops writing for good (a new world is being made). */
  stop(): void;
}

export function createSaver(options: SaverOptions): Saver {
  const now = options.now ?? Date.now;
  let started = -Infinity;
  let busy: Promise<void> | undefined;
  let stopped = false;
  const report = { writes: 0, failures: 0, lastAt: 0, lastError: '', lastTick: 0 };

  const write = (): Promise<void> => {
    const at = now();
    const tick = options.state.tick;
    const w = takeSave(options.state, options.tracker, {
      isEnabled: options.isEnabled,
      now: at,
      created: options.created,
      hz: options.hz,
    });
    started = at;
    const p = options.store.write(w).then(
      () => {
        report.writes++;
        report.lastAt = at;
        report.lastTick = tick;
      },
      (error: unknown) => {
        report.failures++;
        report.lastError = error instanceof Error ? error.message : String(error);
        // What this write held is not in the store: the next one writes everything.
        options.tracker.full = true;
      },
    );
    const mine: Promise<void> = p.finally(() => {
      if (busy === mine) busy = undefined;
    });
    busy = mine;
    return mine;
  };

  return {
    report,
    tick() {
      if (stopped || busy || now() - started < SAVE_EVERY) return;
      void write();
    },
    async flush() {
      if (stopped) return;
      if (busy) await busy;
      if (stopped) return;
      await write();
    },
    stop() {
      stopped = true;
    },
  };
}
