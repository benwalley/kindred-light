import type { Tuning } from '../config/tuning';
import { askToKeepStorage } from '../platform/storage';
import {
  createIdbStore,
  createSaver,
  createTracker,
  databaseName,
  loadWorld,
  type SaveReport,
  type Saver,
  type SaveStore,
  wholeSave,
} from '../save';
import { createWorldState, HomePhase, tuningSwitch } from '../sim';
import type { SimState } from '../sim/state';

/**
 * The world this device plays (PH4.5, DEC-0123): loaded from the save at boot, or new, and
 * written as it is played (SAV-04).
 *
 * - `new`: no world was saved; this one is, from its first frame.
 * - `loaded`: the saved world, carrying on.
 * - `recovered`: the save couldn't be loaded; it is kept in the backup store and a new world
 *   begins (SAV-03).
 * - `readOnly`: the save is a newer build's, or storage can't be read: this world is not saved,
 *   so the save is left alone.
 * - `off`: a throwaway world (`?debug&sparks=N`, smoke tests), never loaded or saved.
 */
export type WorldStatus = 'new' | 'loaded' | 'recovered' | 'readOnly' | 'off';

export interface World {
  readonly state: SimState;
  readonly status: WorldStatus;
  /** Why the save wasn't used, for `recovered` and `readOnly`; a section that started fresh for `loaded`. */
  readonly note: string;
  /** For `loaded`: the optional save sections that couldn't be read and started fresh (SAV-13). */
  readonly fresh: readonly string[];
  /** What the saver has done, or undefined if this world isn't saved. */
  readonly report: SaveReport | undefined;
  /** Call between steps: writes when it is time, and asks to keep storage once home is settled. */
  afterSteps(): void;
  /**
   * Forgets the saved world and starts again: from Settings (PH4.6) the world you had is kept as
   * a backup first (`keep`); the debug panel's New world forgets it.
   */
  newWorld(keep?: boolean): Promise<void>;
  /** When the world began, ms since the epoch (wall time; display only). */
  readonly created: number;
  destroy(): void;
}

export interface WorldOptions {
  /** The build's base path, for the database name (SAV-09). */
  readonly base: string;
  /** A throwaway world of this many sparks (debug), never saved. */
  readonly sparks?: number;
}

export async function openWorld(tuning: Tuning, options: WorldOptions): Promise<World> {
  const isEnabled = tuningSwitch(tuning);
  if (options.sparks !== undefined) {
    return unsaved(createWorldState(tuning, { sparks: options.sparks }), 'off', '');
  }
  const store = createIdbStore(databaseName(options.base));
  const result = await loadWorld(store, isEnabled);
  if (result.kind === 'readOnly') {
    console.warn(`Kindred Light: playing without saving: ${result.reason}`);
    return unsaved(createWorldState(tuning), 'readOnly', result.reason);
  }
  if (result.kind === 'loaded') {
    const note = result.problems.join('; ');
    if (note) console.warn(`Kindred Light: part of the save started fresh: ${note}`);
    // Each problem is "section: why" (restoreSave).
    const fresh = result.problems.map((p) => p.slice(0, Math.max(0, p.indexOf(':'))));
    return saved(
      store,
      result.state,
      'loaded',
      note,
      createTracker(result.state, result.meta),
      result.meta.created,
      fresh,
    );
  }
  const state = createWorldState(tuning);
  const note = result.kind === 'broken' ? result.reason : '';
  if (note) console.error(`Kindred Light: the save couldn't be loaded and is kept: ${note}`);
  return saved(
    store,
    state,
    result.kind === 'broken' ? 'recovered' : 'new',
    note,
    createTracker(state),
    Date.now(),
  );

  function saved(
    store: SaveStore,
    state: SimState,
    status: WorldStatus,
    note: string,
    tracker: ReturnType<typeof createTracker>,
    created: number,
    fresh: readonly string[] = [],
  ): World {
    const saver: Saver = createSaver({
      state,
      store,
      tracker,
      created,
      isEnabled,
      hz: tuning.sim.hz,
    });
    // Hidden or closing: write now (SAV-04). A phone may never come back to the page.
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden') void saver.flush();
    };
    const onPageHide = (): void => void saver.flush();
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    let asked = false;
    return {
      state,
      status,
      note,
      fresh,
      report: saver.report,
      afterSteps() {
        saver.tick();
        if (!asked && state.home.phase === HomePhase.home) {
          asked = true;
          void askToKeepStorage();
        }
      },
      created,
      async newWorld(keep = false) {
        saver.stop();
        if (keep) {
          await store.backup(
            wholeSave(state, { isEnabled, now: Date.now(), created, hz: tuning.sim.hz }),
          );
        }
        await store.clear();
        window.location.reload();
      },
      destroy() {
        saver.stop();
        document.removeEventListener('visibilitychange', onHidden);
        window.removeEventListener('pagehide', onPageHide);
      },
    };
  }
}

function unsaved(state: SimState, status: WorldStatus, note: string): World {
  return {
    state,
    status,
    note,
    fresh: [],
    report: undefined,
    created: Date.now(),
    afterSteps: () => undefined,
    newWorld() {
      window.location.reload();
      return Promise.resolve();
    },
    destroy: () => undefined,
  };
}
