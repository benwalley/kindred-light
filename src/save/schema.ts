import { STAR_NAMES } from '../sim/groups/names';
import { spreadLight } from '../sim/light/spread';
import {
  createCrystals,
  createGloom,
  createHold,
  CRYSTAL_KINDS,
  FIRST_GROUP_NAME,
  GroupKind,
  HeldChoice,
  LIGHT_START,
  SwarmKind,
  type CrystalKindId,
  type GloomPlanet,
  type HeldChoiceId,
  type Hold,
  type SimState,
  type StateField,
} from '../sim/state';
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
 * The save's layout (PH4.5, DEC-0123, save-system.md). `SCHEMA_VERSION` changes when the overall
 * layout does (the stores, the meta), and when a section's version does, so each build's versions
 * have a golden save (save-system.md); each section has its own version and migrations
 * (SAV-11), so changing one system migrates only its section. Schema 2 (PH4.7) adds the `crystals`
 * section; a schema 1 save loads without it, as a world with no crystals yet. Schema 3 (DEC-0131)
 * brings `flock` 2, where no spark is you (`flockTo2`). Schema 4 (DEC-0132) brings `flock` 3, with
 * no pool: light lives in the sparks (`flockTo3`). Schema 5 (PH5.2) adds the `gloom` section; an
 * older save loads without it, its Gloom planets all full, as they were from the seed. Schema 6
 * (PH5.3) brings `gloom` 2, with the swarms out, their shades and how long each group has stayed
 * in one place (`gloomTo2`): a `gloom` 1 save has none out. Schema 7 (PH5.4, DEC-0153) brings
 * `home` 2 with the other planets you hold (`homeTo2`) and `gloom` 3 with freed planets, their
 * Held and the defenders' side (`gloomTo3`). Schema 8 (PH5.5, DEC-0154) brings `home` 3 with each
 * planet's guards (`homeTo3`) and `gloom` 4 with planets the Gloom took and the raids out
 * (`gloomTo4`).
 */
export const SCHEMA_VERSION = 8;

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
/** `home` 1 to 2 (PH5.4, DEC-0152): no other planet held yet. */
function homeTo2(save: StoredSave): void {
  const home = save.sections['home'];
  if (!isPlainObject(home)) return;
  (home as Record<string, SaveValue>)['holds'] = [];
}

/**
 * `home` 2 to 3 (PH5.5, DEC-0154): planets you hold send guards out to meet a raid. A `home` 2
 * save has none out.
 */
function homeTo3(save: StoredSave): void {
  const home = save.sections['home'];
  if (!isPlainObject(home)) return;
  const h = home as Record<string, SaveValue>;
  const inner = h['home'];
  if (isPlainObject(inner)) (inner as Record<string, SaveValue>)['guards'] = [];
  const holds = h['holds'];
  if (Array.isArray(holds)) {
    for (const hold of holds) {
      if (isPlainObject(hold)) (hold as Record<string, SaveValue>)['guards'] = [];
    }
  }
}

/**
 * `gloom` 3 to 4 (PH5.5, DEC-0154): the Gloom takes planets and raids them. Each planet gains
 * [taken], 0: none taken yet; the swarms gain a raid's planet, warning, nearness and time with no
 * defender (none raids yet).
 */
function gloomTo4(save: StoredSave): void {
  const gloom = save.sections['gloom'];
  if (!isPlainObject(gloom)) return;
  const g = gloom as Record<string, SaveValue>;
  const planets = g['planets'];
  if (Array.isArray(planets)) {
    g['planets'] = planets.map((row) => (Array.isArray(row) ? [...row, 0] : row));
  }
  const swarms = g['swarms'];
  if (isPlainObject(swarms)) {
    const fresh = createGloom().swarms;
    const w = swarms as Record<string, SaveValue>;
    for (const key of ['to', 'toX', 'toY', 'toR', 'warnedAt', 'near', 'took'] as const) {
      w[key] = cloneData(fresh[key], `gloom.swarms.${key}`);
    }
  }
}

/**
 * `gloom` 1 to 2 (PH5.3): swarms come in. A `gloom` 1 save has none out, no shades out and no
 * group that has stayed anywhere yet.
 */
function gloomTo2(save: StoredSave): void {
  const gloom = save.sections['gloom'];
  if (!isPlainObject(gloom)) return;
  const g = gloom as Record<string, SaveValue>;
  const fresh = createGloom();
  g['shades'] = cloneData(fresh.shades, 'gloom.shades');
  g['swarms'] = cloneData(fresh.swarms, 'gloom.swarms');
  g['stay'] = cloneData(fresh.stay, 'gloom.stay');
}

/**
 * `gloom` 2 to 3 (PH5.4, DEC-0153): planets can be freed and their Held chosen about. Each planet
 * gains [freed, choice, lit, litAt], none of them set (-1, freed 0); the swarms gain the side
 * their defenders lean to (`dx`, `dy`, 0: none defends yet); `ranAt` is -1 until the next step.
 */
function gloomTo3(save: StoredSave): void {
  const gloom = save.sections['gloom'];
  if (!isPlainObject(gloom)) return;
  const g = gloom as Record<string, SaveValue>;
  const planets = g['planets'];
  if (Array.isArray(planets)) {
    g['planets'] = planets.map((row) => (Array.isArray(row) ? [...row, 0, -1, -1, -1] : row));
  }
  const swarms = g['swarms'];
  if (isPlainObject(swarms)) {
    const fresh = createGloom().swarms;
    const w = swarms as Record<string, SaveValue>;
    w['dx'] = cloneData(fresh.dx, 'gloom.swarms.dx');
    w['dy'] = cloneData(fresh.dy, 'gloom.swarms.dy');
  }
  g['ranAt'] = -1;
}

/**
 * `flock` 1 to 2 (DEC-0131): no spark is you. Your spark's index (`leader`) and your group's
 * order (`order`) go; the group you fly or flew last (`led`) comes in, 0. Slot 0 becomes an
 * ordinary group led by your old spark, with the order it had (`lead`, `hold` where its leader
 * is, or `goto` its point), and "Your flock" takes the first star name no other group has. The
 * plume, trail and path are slot 0's (`plume.of`).
 */
function flockTo2(save: StoredSave): void {
  const flock = save.sections['flock'];
  if (!isPlainObject(flock)) return;
  const f = flock as Record<string, SaveValue>;
  const leader = typeof f['leader'] === 'number' ? f['leader'] : 0;
  const order = isPlainObject(f['order']) ? (f['order'] as Record<string, SaveValue>) : {};
  const groups = f['groups'];
  if (isPlainObject(groups)) {
    const g = groups as Record<string, SaveValue>;
    const kind = g['kind'];
    const lead = g['leader'];
    const x = g['x'];
    const y = g['y'];
    const arrived = g['arrived'];
    const into = g['into'];
    const name = g['name'];
    const posX = f['posX'];
    const posY = f['posY'];
    const was = order['kind'];
    const at = (a: SaveValue | undefined): number =>
      a instanceof Float32Array ? (a[leader] ?? 0) : 0;
    if (kind instanceof Uint8Array) {
      kind[0] = was === 'goto' ? GroupKind.goto : was === 'hold' ? GroupKind.hold : GroupKind.lead;
    }
    if (lead instanceof Int32Array) lead[0] = leader;
    const goto = was === 'goto';
    const ox = typeof order['x'] === 'number' ? order['x'] : 0;
    const oy = typeof order['y'] === 'number' ? order['y'] : 0;
    if (x instanceof Float32Array) x[0] = goto ? ox : at(posX);
    if (y instanceof Float32Array) y[0] = goto ? oy : at(posY);
    if (arrived instanceof Uint8Array) arrived[0] = 0;
    if (into instanceof Int8Array) into[0] = -1;
    if (Array.isArray(name) && name[0] === 'Your flock') {
      const used = new Set<SaveValue>();
      for (let s = 1; s < name.length; s++) {
        if (kind instanceof Uint8Array && kind[s] !== GroupKind.free) used.add(name[s] ?? '');
      }
      name[0] = STAR_NAMES.find((star) => !used.has(star)) ?? FIRST_GROUP_NAME;
    }
  }
  const plume = f['plume'];
  if (isPlainObject(plume)) (plume as Record<string, SaveValue>)['of'] = 0;
  f['led'] = 0;
  delete f['leader'];
  delete f['order'];
}

/**
 * Flock 2 to 3 (DEC-0132): the pool goes. Its light spreads over the sparks in play, the
 * emptiest first, up to `LIGHT_START` (the limit before any Light crystal), as a gathered mote's
 * does; what no spark can hold is lost.
 */
function flockTo3(save: StoredSave): void {
  const flock = save.sections['flock'];
  if (!isPlainObject(flock)) return;
  const f = flock as Record<string, SaveValue>;
  const pool = typeof f['pool'] === 'number' ? f['pool'] : 0;
  const light = f['light'];
  const group = f['group'];
  const count = typeof f['sparkCount'] === 'number' ? f['sparkCount'] : 0;
  if (pool > 0 && light instanceof Float32Array && group instanceof Uint8Array) {
    const n = Math.max(0, Math.min(Math.floor(count), light.length, group.length));
    spreadLight(light, group, n, pool, LIGHT_START, new Float32Array(light.length));
  }
  delete f['pool'];
}

export const SECTIONS: readonly SectionDef[] = [
  plain('world', 1, ['tick', 'seed']),
  plain(
    'flock',
    3,
    [
      'sparkCount',
      'led',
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
      'group',
      'groups',
      'loose',
      'light',
    ],
    { migrations: { 1: flockTo2, 2: flockTo3 } },
  ),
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
  {
    // Home (PH4.4) as it is; from version 2 (PH5.4, DEC-0152) every other planet you hold or are
    // settling, each as home is with its ID, place and size; from version 3 (PH5.5, DEC-0154)
    // each with its guards out.
    name: 'home',
    version: 3,
    owner: 'home',
    fields: ['home', 'holds'],
    migrations: { 1: homeTo2, 2: homeTo3 },
    save: (state) => ({
      home: cloneData(state.home, 'home.home'),
      holds: [...state.holds.values()].map((h, i) => cloneData(h, `home.holds[${i}]`)),
    }),
    load(state, data) {
      const d = objectOf(data, 'home');
      if (!('home' in d)) throw new SaveShapeError('home.home', 'is missing');
      assignData(
        state as unknown as Record<string, unknown>,
        'home',
        d['home'] as SaveValue,
        'home.home',
      );
      const list = d['holds'];
      if (!Array.isArray(list)) throw new SaveShapeError('home.holds', 'expected a list');
      const holds = new Map<number, Hold>();
      list.forEach((item, i) => {
        const o = objectOf(item, `home.holds[${i}]`);
        const num = (key: string): number => {
          const v = o[key];
          if (typeof v !== 'number' || !Number.isFinite(v)) {
            throw new SaveShapeError(`home.holds[${i}].${key}`, 'expected a number');
          }
          return v;
        };
        const hold = createHold(num('id'), num('x'), num('y'), num('r'));
        const into = { hold } as Record<string, unknown>;
        assignData(into, 'hold', { ...o } as SaveValue, `home.holds[${i}]`);
        for (const spark of [...hold.ring, ...hold.guards]) {
          if (!(spark >= 0 && spark < state.sparkCount)) {
            throw new SaveShapeError(`home.holds[${i}]`, `not a spark in use: ${spark}`);
          }
        }
        holds.set(hold.id, hold);
      });
      state.holds = holds;
    },
  },
  {
    // Glowing rocks and crystals (PH4.7, DEC-0127): the rocks mined, the groups of rocks being
    // mined with their miners, your stores and the crystals set. `boosts` is worked out on load.
    name: 'crystals',
    version: 1,
    owner: 'crystals',
    fields: ['crystals'],
    migrations: {},
    save: (state) => {
      const c = state.crystals;
      return {
        mined: c.mined.ids(),
        jobs: c.jobs.map((j) => ({
          site: j.site,
          wait: j.wait.map((w) => [w.group, w.since]),
          progress: [...j.progress],
          miners: j.miners.map((m) => [m.spark, m.group, m.rock, m.x, m.y, m.from, m.to]),
        })),
        stores: c.stores.map((k) => [k.kind, k.ring]),
        set: c.set.map((k) => [k.kind, k.ring, k.planet]),
      };
    },
    load(state, data) {
      const d = objectOf(data, 'crystals');
      const c = createCrystals();
      for (const id of numbers(d['mined'], 'crystals.mined')) c.mined.add(id);
      const jobs = d['jobs'];
      if (!Array.isArray(jobs)) throw new SaveShapeError('crystals.jobs', 'expected a list');
      jobs.forEach((job, i) => {
        const j = objectOf(job, `crystals.jobs[${i}]`);
        const site = j['site'];
        if (typeof site !== 'number')
          throw new SaveShapeError(`crystals.jobs[${i}].site`, 'expected a number');
        c.jobs.push({
          site,
          wait: tuples(j['wait'], 2, `crystals.jobs[${i}].wait`).map(([group, since]) => ({
            group: group ?? 0,
            since: since ?? 0,
          })),
          progress: numbers(j['progress'], `crystals.jobs[${i}].progress`),
          miners: tuples(j['miners'], 7, `crystals.jobs[${i}].miners`).map((m) => {
            const spark = m[0] ?? 0;
            if (!(spark >= 0 && spark < state.sparkCount)) {
              throw new SaveShapeError(`crystals.jobs[${i}].miners`, 'not a spark in use');
            }
            return {
              spark,
              group: m[1] ?? 0,
              rock: m[2] ?? 0,
              x: m[3] ?? 0,
              y: m[4] ?? 0,
              from: m[5] ?? 0,
              to: m[6] ?? 0,
            };
          }),
        });
      });
      c.stores = tuples(d['stores'], 2, 'crystals.stores').map(([kind, ring]) =>
        crystal(kind ?? 0, ring ?? 0, 'crystals.stores'),
      );
      c.set = tuples(d['set'], 3, 'crystals.set').map(([kind, ring, planet]) => ({
        ...crystal(kind ?? 0, ring ?? 0, 'crystals.set'),
        planet: planet ?? 0,
      }));
      state.crystals = c;
    },
  },
  {
    // The Gloom (PH5.2, GLM-30): the Gloom planets whose shades have changed, each as
    // [id, shades then, tick then]; the rest come from the seed, full. PH5.3 (GLM-35, LGT-33):
    // the swarms out, their shades and how long each group has stayed in one place, as they are.
    // The duels are worked out again every step, so they are not saved. PH5.4 (GLM-33, GLM-41,
    // DEC-0153): each planet also as [freed 0 or 1, choice, lit, litAt], -1 where unset; the
    // tick Gloom last ran, so a load shows Gloom planets held before its first step. PH5.5
    // (GLM-31, GLM-37, DEC-0154): each planet also as [taken 0 or 1]; the raids are in the swarms.
    name: 'gloom',
    version: 4,
    owner: 'gloom',
    fields: ['gloom'],
    migrations: { 1: gloomTo2, 2: gloomTo3, 3: gloomTo4 },
    save: (state) => ({
      planets: [...state.gloom.planets].map(([id, p]) => [
        id,
        p.shades,
        p.since,
        p.freed ? 1 : 0,
        p.choice ?? -1,
        p.lit ?? -1,
        p.litAt ?? -1,
        p.taken ? 1 : 0,
      ]),
      ranAt: state.gloom.ranAt,
      shades: cloneData(state.gloom.shades, 'gloom.shades'),
      swarms: cloneData(state.gloom.swarms, 'gloom.swarms'),
      stay: cloneData(state.gloom.stay, 'gloom.stay'),
    }),
    load(state, data) {
      const d = objectOf(data, 'gloom');
      const g = createGloom();
      const rows = tuples(d['planets'], 8, 'gloom.planets');
      for (const [
        id = 0,
        shades = 0,
        since = 0,
        freed = 0,
        choice = -1,
        lit = -1,
        litAt = -1,
        taken = 0,
      ] of rows) {
        if (!Number.isInteger(id) || id < 0) {
          throw new SaveShapeError('gloom.planets', `bad planet ${id}`);
        }
        if (!Number.isInteger(shades) || shades < 0) {
          throw new SaveShapeError('gloom.planets', `bad shades ${shades}`);
        }
        if (freed !== 0 && freed !== 1)
          throw new SaveShapeError('gloom.planets', `bad freed ${freed}`);
        if (taken !== 0 && taken !== 1)
          throw new SaveShapeError('gloom.planets', `bad taken ${taken}`);
        if (choice !== -1 && !(Object.values(HeldChoice) as number[]).includes(choice)) {
          throw new SaveShapeError('gloom.planets', `bad choice ${choice}`);
        }
        if (lit !== -1 && !(lit >= 0 && lit <= 1)) {
          throw new SaveShapeError('gloom.planets', `bad lit ${lit}`);
        }
        const p: GloomPlanet = { shades, since };
        if (freed === 1) p.freed = true;
        if (choice !== -1) p.choice = choice as HeldChoiceId;
        if (lit !== -1) p.lit = lit;
        if (litAt !== -1) p.litAt = litAt;
        if (taken === 1) p.taken = true;
        g.planets.set(id, p);
      }
      const ranAt = d['ranAt'];
      if (typeof ranAt !== 'number' || !Number.isInteger(ranAt)) {
        throw new SaveShapeError('gloom.ranAt', `bad tick ${String(ranAt)}`);
      }
      g.ranAt = ranAt;
      const into = g as unknown as Record<string, unknown>;
      for (const key of ['shades', 'swarms', 'stay'] as const) {
        const part = d[key];
        if (part === undefined) throw new SaveShapeError(`gloom.${key}`, 'is missing');
        assignData(into, key, part, `gloom.${key}`);
      }
      const { swarm, foe } = g.shades;
      for (let i = 0; i < swarm.length; i++) {
        const s = swarm[i] ?? -1;
        if (s >= g.swarms.kind.length || (s >= 0 && g.swarms.kind[s] === SwarmKind.free)) {
          throw new SaveShapeError('gloom.shades', `shade ${i} is in no swarm out`);
        }
        const f = foe[i] ?? -1;
        if (f >= state.sparkCount) throw new SaveShapeError('gloom.shades', `bad foe ${f}`);
        const a = g.shades.aim[i] ?? -1;
        if (a >= state.sparkCount) throw new SaveShapeError('gloom.shades', `bad aim ${a}`);
      }
      state.gloom = g;
    },
  },
];

/** A list of lists of `n` numbers each. */
function tuples(value: SaveValue | undefined, n: number, path: string): number[][] {
  if (!Array.isArray(value)) throw new SaveShapeError(path, 'expected a list');
  return value.map((v, i) => {
    const row = numbers(v, `${path}[${i}]`);
    if (row.length !== n) throw new SaveShapeError(`${path}[${i}]`, `expected ${n} numbers`);
    return row;
  });
}

/** A crystal of a kind this build knows, from a ring of at least 1. */
function crystal(kind: number, ring: number, path: string): { kind: CrystalKindId; ring: number } {
  if (!Number.isInteger(kind) || kind < 0 || kind >= CRYSTAL_KINDS) {
    throw new SaveShapeError(path, `unknown kind ${kind}`);
  }
  if (!Number.isInteger(ring) || ring < 1) throw new SaveShapeError(path, `bad ring ${ring}`);
  return { kind: kind as CrystalKindId, ring };
}

/** The section with this name. */
export function sectionNamed(name: string): SectionDef | undefined {
  return SECTIONS.find((s) => s.name === name);
}
