import { createState, GroupKind, MAX_GROUPS, type SimState } from '../sim/state';
import { isPlainObject, isTypedArray, SaveShapeError, type SaveValue } from './data';
import {
  GENERATOR_VERSION,
  MOTE_PAGE,
  SCHEMA_VERSION,
  SECTIONS,
  type SaveMeta,
  type SaveWrite,
  type SectionDef,
  type StoredSave,
} from './schema';

/**
 * Turning the world into a save and back (PH4.5, DEC-0123). A save is taken between steps, so
 * it is always a whole step's state; loading builds a fresh state and fills it section by
 * section, checking every piece fits (SAV-10, SAV-13).
 */

/** What the writer remembers between writes, so each writes only what changed (SAV-04). */
export interface SaveTracker {
  /** Gathered motes already in the store. */
  motesSaved: number;
  /** `explored.cleared` when last written: a change means the store is rewritten whole. */
  exploredCleared: number;
  /** The next write is whole (the first write of a new world, or after a failed write). */
  full: boolean;
  /** Versions of sections kept as they were (an optional system switched off, SAV-12). */
  readonly kept: Record<string, number>;
}

/** A tracker for a world just made (`loaded` undefined) or just loaded from `loaded`. */
export function createTracker(state: SimState, loaded?: SaveMeta): SaveTracker {
  return {
    motesSaved: loaded ? state.motesTaken.size : 0,
    exploredCleared: state.explored.cleared,
    full: loaded === undefined,
    kept: { ...(loaded?.sections ?? {}) },
  };
}

export interface TakeOptions {
  /** Whether an optional system runs; its section is skipped while it is off (SAV-12). */
  readonly isEnabled: (name: string) => boolean;
  /** Wall time now and when the world began, ms (display only). */
  readonly now: number;
  readonly created: number;
  /** Steps a second (`sim.hz`), for the play time. */
  readonly hz: number;
}

/** The write for the world as it is now: every small section, the changed chunks and pages. */
export function takeSave(state: SimState, tracker: SaveTracker, options: TakeOptions): SaveWrite {
  const sections: Record<string, SaveValue> = {};
  const versions: Record<string, number> = { ...tracker.kept };
  let explored: [number, Uint8Array][] = [];
  let clearExplored = false;
  const motes: [number, Uint32Array][] = [];
  for (const s of SECTIONS) {
    if (s.owner && !options.isEnabled(s.owner)) continue;
    sections[s.name] = s.save(state);
    versions[s.name] = s.version;
    if (s.name === 'explored') {
      const map = state.explored;
      const changed = map.takeChanged();
      if (tracker.full || map.cleared !== tracker.exploredCleared) {
        clearExplored = true;
        explored = [...map.entries()].map(([k, cells]) => [k, cells.slice()]);
      } else {
        for (const k of changed) {
          const cells = map.chunk(k);
          if (cells) explored.push([k, cells.slice()]);
        }
      }
      tracker.exploredCleared = map.cleared;
    } else if (s.name === 'motes') {
      const taken = state.motesTaken;
      const from = tracker.full ? 0 : Math.floor(tracker.motesSaved / MOTE_PAGE);
      for (let p = from; p * MOTE_PAGE < taken.size; p++) {
        const n = Math.min(MOTE_PAGE, taken.size - p * MOTE_PAGE);
        const page = new Uint32Array(n);
        for (let i = 0; i < n; i++) page[i] = taken.idAt(p * MOTE_PAGE + i);
        motes.push([p, page]);
      }
      tracker.motesSaved = taken.size;
    }
  }
  tracker.full = false;
  return {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      created: options.created,
      lastPlayed: options.now,
      playTime: state.tick / Math.max(1, options.hz),
      sections: versions,
    },
    sections,
    explored,
    clearExplored,
    motes,
  };
}

/** The whole save a write would leave in an empty store (golden saves, tests, export). */
export function wholeSave(state: SimState, options: TakeOptions): StoredSave {
  const tracker = createTracker(state);
  const write = takeSave(state, tracker, options);
  return {
    meta: write.meta,
    sections: { ...write.sections },
    explored: new Map(write.explored.map(([k, v]) => [k, v])),
    motes: new Map(write.motes.map(([k, v]) => [k, v])),
  };
}

export interface Restored {
  readonly state: SimState;
  /** Optional sections that couldn't be read and start fresh (SAV-13), with why. */
  readonly problems: readonly string[];
}

/**
 * A state from a save already migrated to the current versions. Throws if `world` or `flock`
 * can't be read; an optional section that can't be read starts from its default (SAV-13), and
 * one whose system is off is left out of the state (SAV-12).
 */
export function restoreSave(save: StoredSave, isEnabled: (name: string) => boolean): Restored {
  const flock = save.sections['flock'];
  const world = save.sections['world'];
  if (!isPlainObject(flock)) throw new SaveShapeError('flock', 'is missing');
  if (!isPlainObject(world)) throw new SaveShapeError('world', 'is missing');
  const posX = flock['posX'];
  const sparkCount = flock['sparkCount'];
  const seed = world['seed'];
  if (!isTypedArray(posX) || posX.length < 1) throw new SaveShapeError('flock.posX', 'is missing');
  const capacity = posX.length;
  if (typeof sparkCount !== 'number' || !(sparkCount >= 1 && sparkCount <= capacity)) {
    throw new SaveShapeError('flock.sparkCount', `must be 1 to ${capacity}`);
  }
  if (typeof seed !== 'number') throw new SaveShapeError('world.seed', 'is missing');
  const make = (): SimState =>
    createState({ sparks: Math.round(sparkCount), capacity, seed: Math.round(seed) });
  const state = make();
  let fresh: SimState | undefined;
  const problems: string[] = [];
  for (const s of SECTIONS) {
    const data = save.sections[s.name];
    if (s.owner && !isEnabled(s.owner)) continue;
    if (data === undefined) {
      if (!s.owner) throw new SaveShapeError(s.name, 'is missing');
      continue;
    }
    try {
      s.load(state, data, save);
    } catch (error) {
      if (!s.owner) throw error;
      problems.push(`${s.name}: ${error instanceof Error ? error.message : String(error)}`);
      fresh ??= make();
      reset(state, fresh, s);
    }
  }
  const led = state.led;
  if (!(
    led === -1 ||
    (led >= 0 && led < MAX_GROUPS && state.groups.kind[led] !== GroupKind.free)
  )) {
    throw new SaveShapeError('flock.led', 'is not -1 or a group in use');
  }
  return { state, problems };
}

/** Puts a section's fields back to a new world's. */
function reset(state: SimState, fresh: SimState, s: SectionDef): void {
  const target = state as unknown as Record<string, unknown>;
  const from = fresh as unknown as Record<string, unknown>;
  for (const f of s.fields) target[f] = from[f];
}
