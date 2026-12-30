import type { SimState, StateField } from '../sim/state';
import { IdSet } from '../sim/motes/taken';
import { CHUNK } from '../sim/sight/explored';
import {
  assignData,
  cloneData,
  isPlainObject,
  SaveShapeError,
  type SaveObject,
  type SaveValue,
} from './data';

/**
 * The save's layout (PH4.5, DEC-0123, save-system.md). `SCHEMA_VERSION` changes only when the
 * overall layout does (the stores, the meta); each section has its own version and migrations
 * (SAV-11), so changing one system migrates only its section.
 */
export const SCHEMA_VERSION = 1;

/** How the world is made from the seed (GEN-04): saved so a later generator can tell. */
export const GENERATOR_VERSION = 1;

/** Gathered motes are saved this many IDs to a page, oldest first (DEC-0123). */
export const MOTE_PAGE = 4096;

export interface SaveMeta {
  readonly schemaVersion: number;
  readonly generatorVersion: number;
  /** When the world began and was last saved, ms since 1970: for display only, never logic. */
  readonly created: number;
  readonly lastPlayed: number;
  /** Seconds of play: the world's own time. */
  readonly playTime: number;
  /** Each section's version, by name. */
  readonly sections: Readonly<Record<string, number>>;
}

/**
 * A whole save as read back. `explored` and `motes` hold the two sections that grow with play,
 * kept in their own stores so a write touches only their changed chunks and pages.
 */
export interface StoredSave {
  meta: SaveMeta;
  sections: Record<string, SaveValue>;
  explored: Map<number, Uint8Array>;
  motes: Map<number, Uint32Array>;
}

/** One write: every small section, and only the chunks and pages that changed. */
export interface SaveWrite {
  readonly meta: SaveMeta;
  readonly sections: Readonly<Record<string, SaveValue>>;
  /** Where you have been: the chunks that changed; with `clearExplored`, the store is emptied first. */
  readonly explored: readonly (readonly [number, Uint8Array])[];
  readonly clearExplored: boolean;
  /** Gathered motes: the pages that changed. */
  readonly motes: readonly (readonly [number, Uint32Array])[];
}

/** A step from one version of a section to the next: pure, the old save in, changed in place. */
export type Migration = (save: StoredSave) => void;

export interface SectionDef {
  readonly name: string;
  readonly version: number;
  /** The optional system that owns it (MOD-07); while it is off its section is kept as it is (SAV-12). */
  readonly owner?: string;
  /** The state fields it holds: every saved field is in exactly one section (tested). */
  readonly fields: readonly StateField[];
  /** Migrations by the version they start from: `migrations[1]` takes version 1 to 2. */
  readonly migrations: Readonly<Record<number, Migration>>;
  /** Its data from the state (chunked sections write their chunks apart, `snapshot.ts`). */
  save(state: SimState): SaveValue;
  /** Puts its data back into a fresh state; throws `SaveShapeError` if it doesn't fit. */
  load(state: SimState, data: SaveValue, save: StoredSave): void;
}

/** A section that is just its fields, each copied as it is. */
function plain(
  name: string,
  version: number,
  fields: readonly StateField[],
  extra: Partial<Pick<SectionDef, 'owner' | 'migrations'>> = {},
): SectionDef {
  return {
    name,
    version,
    fields,
    migrations: extra.migrations ?? {},
    ...(extra.owner ? { owner: extra.owner } : {}),
    save(state) {
      const out: Record<string, SaveValue> = {};
      for (const f of fields) out[f] = cloneData(state[f], `${name}.${f}`);
      return out;
    },
    load(state, data) {
      const d = objectOf(data, name);
      for (const f of fields) {
        if (!(f in d)) throw new SaveShapeError(`${name}.${f}`, 'is missing');
        assignData(
          state as unknown as Record<string, unknown>,
          f,
          d[f] as SaveValue,
          `${name}.${f}`,
        );
      }
    },
  };
}

function objectOf(data: SaveValue, path: string): SaveObject {
  if (!isPlainObject(data)) throw new SaveShapeError(path, 'expected an object');
  return data as SaveObject;
}

function numbers(value: SaveValue | undefined, path: string): number[] {
  if (!Array.isArray(value)) throw new SaveShapeError(path, 'expected a list of numbers');
  return value.map((v, i) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new SaveShapeError(`${path}[${i}]`, 'expected a number');
    }
    return v;
  });
}

/**
 * Every section, in load order. `world` and `flock` are required: a save without them can't be
 * loaded. The others belong to optional systems.
 */
export const SECTIONS: readonly SectionDef[] = [
  plain('world', 1, ['tick', 'seed']),
  plain('flock', 1, [
    'sparkCount',
    'leader',
    'posX',
    'posY',
    'velX',
    'velY',
    'placeAngle',
    'placeShare',
    'lateral',
    'heading',
    'turnRate',
    'streamFactor',
    'smoothVelX',
    'smoothVelY',
    'bendRate',
    'shape',
    'trail',
    'path',
    'plume',
    'orbitFree',
    'braking',
    'order',
    'group',
    'groups',
    'loose',
    'light',
    'pool',
  ]),
  {
    // The motes gathered (PH2.5): their IDs, oldest first, in pages of `MOTE_PAGE`.
    name: 'motes',
    version: 1,
    owner: 'motes',
    fields: ['motesTaken'],
    migrations: {},
    save: (state) => ({ count: state.motesTaken.size }),
    load(state, data, save) {
      const count = objectOf(data, 'motes')['count'];
      if (typeof count !== 'number' || !(count >= 0)) {
        throw new SaveShapeError('motes.count', 'expected a count');
      }
      const taken = new IdSet(Math.max(64, count));
      for (let p = 0; p * MOTE_PAGE < count; p++) {
        const page = save.motes.get(p);
        const want = Math.min(MOTE_PAGE, count - p * MOTE_PAGE);
        if (!page || page.length < want) throw new SaveShapeError(`motes page ${p}`, 'is short');
        for (let i = 0; i < want; i++) taken.add(page[i] ?? 0);
      }
      state.motesTaken = taken;
    },
  },
  {
    // Beacons (PH4.3): the light in each unlit beacon you have fed, and the beacons lit.
    name: 'beacons',
    version: 1,
    owner: 'beacons',
    fields: ['beaconFill', 'beaconsLit'],
    migrations: {},
    save: (state) => ({
      fillIds: [...state.beaconFill.keys()],
      fill: [...state.beaconFill.values()],
      lit: state.beaconsLit.ids(),
    }),
    load(state, data) {
      const d = objectOf(data, 'beacons');
      const ids = numbers(d['fillIds'], 'beacons.fillIds');
      const fill = numbers(d['fill'], 'beacons.fill');
      if (ids.length !== fill.length) throw new SaveShapeError('beacons.fill', 'length differs');
      state.beaconFill.clear();
      ids.forEach((id, i) => state.beaconFill.set(id, fill[i] ?? 0));
      for (const id of numbers(d['lit'], 'beacons.lit')) state.beaconsLit.add(id);
    },
  },
  {
    // Where you have been (PH4.3, WLD-17): its chunks are in their own store.
    name: 'explored',
    version: 1,
    owner: 'sight',
    fields: ['explored'],
    migrations: {},
    save: (state) => ({ cell: state.explored.cell, chunk: CHUNK }),
    load(state, data, save) {
      const d = objectOf(data, 'explored');
      if (d['cell'] !== state.explored.cell || d['chunk'] !== CHUNK) {
        throw new SaveShapeError('explored', 'cell or chunk size differs');
      }
      for (const [key, cells] of save.explored) state.explored.restore(key, cells);
    },
  },
  plain('home', 1, ['home'], { owner: 'home' }),
];

/** The section with this name. */
export function sectionNamed(name: string): SectionDef | undefined {
  return SECTIONS.find((s) => s.name === name);
}
