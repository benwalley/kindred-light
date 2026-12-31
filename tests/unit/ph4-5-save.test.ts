import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import {
  createMemoryStore,
  createSaver,
  createTracker,
  loadWorld,
  migrate,
  restoreSave,
  saveFromJson,
  saveToJson,
  SECTIONS,
  takeSave,
  wholeSave,
  type StoredSave,
} from '../../src/save';
import { assignData, cloneData } from '../../src/save/data';
import { MOTE_PAGE, SCHEMA_VERSION, type SectionDef } from '../../src/save/schema';
import { createSim, EventType, type Command } from '../../src/sim';
import { IdSet } from '../../src/sim/motes/taken';
import { CHUNK, ExploredMap } from '../../src/sim/sight/explored';
import { rockId, siteId } from '../../src/sim/crystals/sites';
import { START_PLANET_ID } from '../../src/sim/rocks';
import {
  createHold,
  CrystalKind,
  HeldChoice,
  HomePhase,
  STATE_FIELDS,
  SwarmKind,
  type SimState,
} from '../../src/sim/state';
import { playedWorld, scripted } from '../support/save-world';

/**
 * PH4.5 (DEC-0123, save-system.md): the world saved and loaded. A loaded world carries on
 * exactly as if it had never stopped; only what changed is written (SAV-04); a save is never
 * lost (SAV-01, SAV-03, SAV-12, SAV-13); golden saves of every version still load (SAV-02).
 */

const ON = (): boolean => true;
const TAKE = { isEnabled: ON, now: 1_000, created: 0, hz: 120 };
const GOLDEN = resolve(__dirname, '../saves');

/** Everything a save holds, as text, for comparing two worlds. */
const fingerprint = (state: SimState): string => saveToJson(wholeSave(state, TAKE));

describe('PH4.5 SAV-10: sections', () => {
  it('every saved state field is in exactly one section, and no other field is', () => {
    const counted = new Map<string, number>();
    for (const s of SECTIONS) for (const f of s.fields) counted.set(f, (counted.get(f) ?? 0) + 1);
    for (const [field, info] of Object.entries(STATE_FIELDS)) {
      expect(counted.get(field) ?? 0, field).toBe(info.saved ? 1 : 0);
    }
  });

  it('cloneData and assignData put a piece of state back as it was, and refuse what does not fit', () => {
    const target = { a: new Float32Array([1, 2]), b: { c: 3, d: [1, 2] }, e: 'x' };
    const saved = cloneData(target);
    target.a[0] = 9;
    target.b.c = 0;
    target.b.d.push(3);
    assignData({ v: target }, 'v', saved, 'v');
    expect(target).toEqual({ a: new Float32Array([1, 2]), b: { c: 3, d: [1, 2] }, e: 'x' });
    expect(() =>
      assignData({ v: target }, 'v', { ...(saved as object), a: new Float32Array(3) }, 'v'),
    ).toThrow(/3 values/);
    expect(() => assignData({ v: target }, 'v', { a: new Float32Array(2), e: 'x' }, 'v')).toThrow(
      /missing/,
    );
    expect(() => cloneData(new Map())).toThrow();
  });
});

describe('PH4.5: a loaded world carries on as if it never stopped', () => {
  it('SIM-02: save, JSON and back, load: both worlds stay identical, events and all', () => {
    const a = playedWorld();
    a.run(a.tuning.sim.hz * 30);
    // It did things worth saving: home settled, motes gathered, ground seen.
    expect(a.state.home.phase).toBe(HomePhase.home);
    expect(a.state.motesTaken.size).toBeGreaterThan(0);
    expect(a.state.explored.chunkCount).toBeGreaterThan(0);
    const save = saveFromJson(saveToJson(wholeSave(a.state, TAKE)));
    const { state, problems } = restoreSave(save, ON);
    expect(problems).toEqual([]);
    expect(fingerprint(state)).toBe(fingerprint(a.state));

    const b = createSim({ tuning: a.tuning, state, checks: true });
    const all = Object.values(EventType);
    const ra = a.sim.createEventReader(all);
    const rb = b.createEventReader(all);
    const events = (r: typeof ra): string[] => {
      const out: string[] = [];
      r.open();
      while (r.next()) out.push(`${r.type}:${r.sparkId}:${r.rockId}:${r.value}`);
      return out;
    };
    let steps = a.steps;
    for (let k = 0; k < a.tuning.sim.hz * 8; k++) {
      const tick = a.sim.queries.getTick();
      const commands = scripted(steps++, a.tuning.sim.hz).map((c) => ({ ...c, tick }) as Command);
      a.sim.step(commands);
      b.step(commands);
      expect(events(rb)).toEqual(events(ra));
    }
    expect(fingerprint(state)).toBe(fingerprint(a.state));
  });
});

describe('PH4.5 SAV-04: only what changed is written', () => {
  it('gathered motes are written a page at a time, only the pages that grew', () => {
    const w = playedWorld();
    const taken = new IdSet();
    for (let i = 0; i < MOTE_PAGE + 10; i++) taken.add(i * 7);
    w.state.motesTaken = taken;
    const tracker = createTracker(w.state);
    const first = takeSave(w.state, tracker, TAKE);
    expect(first.motes.map(([p]) => p)).toEqual([0, 1]);
    expect(first.motes[1]?.[1].length).toBe(10);
    expect(takeSave(w.state, tracker, TAKE).motes.map(([p]) => p)).toEqual([1]);
    for (let i = 0; i < MOTE_PAGE; i++) taken.add(1e6 + i);
    expect(takeSave(w.state, tracker, TAKE).motes.map(([p]) => p)).toEqual([1, 2]);
  });

  it('where you have been is written a chunk at a time, only the chunks that changed', () => {
    const w = playedWorld();
    const map = w.state.explored;
    map.mark(0, 0, 300, 50);
    const tracker = createTracker(w.state);
    const first = takeSave(w.state, tracker, TAKE);
    expect(first.clearExplored).toBe(true);
    expect(first.explored.length).toBe(map.chunkCount);
    expect(takeSave(w.state, tracker, TAKE).explored).toEqual([]);
    map.mark(CHUNK * map.cell * 5, 0, 300, 50);
    const next = takeSave(w.state, tracker, TAKE);
    expect(next.clearExplored).toBe(false);
    expect(next.explored.length).toBeGreaterThanOrEqual(1);
    expect(next.explored.length).toBeLessThan(map.chunkCount);
    map.clear();
    expect(takeSave(w.state, tracker, TAKE).clearExplored).toBe(true);
  });

  it('the saver writes every 5 s, and a store that took every write holds the whole world', async () => {
    const w = playedWorld();
    const store = createMemoryStore();
    let clock = 0;
    const saver = createSaver({
      state: w.state,
      store,
      tracker: createTracker(w.state),
      created: 0,
      isEnabled: ON,
      hz: w.tuning.sim.hz,
      now: () => clock,
    });
    for (let s = 0; s < 14; s++) {
      w.run(w.tuning.sim.hz);
      clock += 1000;
      saver.tick();
      await Promise.resolve();
    }
    await saver.flush();
    expect(store.writes).toBe(4);
    const loaded = await loadWorld(store, ON);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind !== 'loaded') return;
    expect(fingerprint(loaded.state)).toBe(fingerprint(w.state));
  });
});

describe('PH4.5: a save is never lost', () => {
  const saved = (): StoredSave => {
    const w = playedWorld();
    w.run(w.tuning.sim.hz * 5);
    return wholeSave(w.state, TAKE);
  };

  it('SAV-12: a switched-off system’s section is kept as it is, and read again when it is back', async () => {
    const save = saved();
    const store = createMemoryStore(save);
    const off = (name: string): boolean => name !== 'home';
    const loaded = await loadWorld(store, off);
    if (loaded.kind !== 'loaded') throw new Error(loaded.kind);
    expect(loaded.state.home.phase).toBe(HomePhase.empty);
    const tracker = createTracker(loaded.state, loaded.meta);
    await store.write(takeSave(loaded.state, tracker, { ...TAKE, isEnabled: off }));
    const back = await loadWorld(store, ON);
    if (back.kind !== 'loaded') throw new Error(back.kind);
    expect(back.state.home).toEqual(restoreSave(save, ON).state.home);
  });

  it('SAV-13: a section that can’t be read starts fresh, kept in the backups; the rest loads', async () => {
    const save = saved();
    save.sections['home'] = { phase: 'nonsense' };
    const store = createMemoryStore(save);
    const loaded = await loadWorld(store, ON);
    if (loaded.kind !== 'loaded') throw new Error(loaded.kind);
    expect(loaded.problems.join()).toMatch(/home/);
    expect(loaded.state.home.phase).toBe(HomePhase.empty);
    expect(loaded.state.tick).toBe(restoreSave(saved(), ON).state.tick);
    expect((await store.backups())[0]?.sections['home']).toEqual({ phase: 'nonsense' });
  });

  it('SAV-03: a save that can’t be migrated or read is kept in the backups first', async () => {
    const save = saved();
    save.meta = { ...save.meta, sections: { ...save.meta.sections, flock: 0 } };
    const store = createMemoryStore(save);
    const loaded = await loadWorld(store, ON);
    expect(loaded.kind).toBe('broken');
    expect(saveToJson((await store.backups())[0] as StoredSave)).toBe(saveToJson(save));
  });

  it('DEC-0123: a save from a newer build is neither loaded nor written over', async () => {
    const save = saved();
    save.meta = { ...save.meta, schemaVersion: SCHEMA_VERSION + 1 };
    const store = createMemoryStore(save);
    const loaded = await loadWorld(store, ON);
    expect(loaded.kind).toBe('readOnly');
    expect(store.writes).toBe(0);
  });

  it('SAV-02, SAV-11: migrations run one version at a time, each section on its own', () => {
    const save = saved();
    const flock = SECTIONS.find((s) => s.name === 'flock') as SectionDef;
    const from = flock.version;
    const v3: SectionDef = {
      ...flock,
      version: from + 2,
      migrations: {
        [from]: (s) => void ((s.sections['flock'] as Record<string, unknown>)['added'] = 1),
        [from + 1]: (s) => {
          const f = s.sections['flock'] as Record<string, number>;
          f['added'] = (f['added'] ?? 0) + 1;
        },
      },
    };
    const sections = SECTIONS.map((s) => (s.name === 'flock' ? v3 : s));
    migrate(save, sections);
    expect((save.sections['flock'] as Record<string, unknown>)['added']).toBe(2);
    expect(save.meta.sections['flock']).toBe(from + 2);
    expect(() =>
      migrate(
        saved(),
        sections.map((s) => (s.name === 'flock' ? { ...v3, migrations: {} } : s)),
      ),
    ).toThrow(/no migration/);
  });

  it('IdSet keeps its IDs in the order they came; ExploredMap puts chunks back exactly', () => {
    const set = new IdSet(4);
    for (const id of [9, 3, 9, 7, 1, 100, 42]) set.add(id);
    expect(set.ids()).toEqual([9, 3, 7, 1, 100, 42]);
    const map = new ExploredMap();
    map.mark(500, -300, 400, 60);
    const copy = new ExploredMap();
    for (const [k, cells] of map.entries()) copy.restore(k, cells);
    expect(copy.cellsSeen).toBe(map.cellsSeen);
    expect(copy.takeChanged()).toEqual([]);
    expect(copy.at(4, -2)).toBe(map.at(4, -2));
  });
});

describe('PH4.5 SAV-02: golden saves', () => {
  const current = Object.fromEntries(SECTIONS.map((s) => [s.name, s.version]));
  const file = resolve(GOLDEN, `v${SCHEMA_VERSION}.json`);

  // `UPDATE_GOLDEN=1 npx vitest run tests/unit/ph4-5-save.test.ts` writes one for this build's
  // versions if it is missing. Never rewrite an old one: it stands for saves already on phones.
  if (process.env['UPDATE_GOLDEN'] && !existsSync(file)) {
    const w = playedWorld(11);
    w.run(w.tuning.sim.hz * 30);
    // From schema 2 (PH4.7): crystals in the stores and one set, so their section is not empty.
    w.state.crystals.mined.add(rockId(siteId(1, 0), 2));
    w.state.crystals.stores.push({ kind: CrystalKind.speed, ring: 2 });
    w.state.crystals.set.push({ kind: CrystalKind.holds, ring: 1, planet: START_PLANET_ID });
    // From schema 5 (PH5.2): a Gloom planet thinned, filling up again.
    w.state.gloom.planets.set(123_456, { shades: 3, since: 600 });
    // From schema 6 (PH5.3): a swarm from it out after group 0, two shades heading in.
    const { swarms, shades } = w.state.gloom;
    swarms.kind[0] = SwarmKind.hunt;
    swarms.from[0] = 123_456;
    swarms.fromX[0] = (w.state.posX[0] ?? 0) - 1_200;
    swarms.fromY[0] = w.state.posY[0] ?? 0;
    swarms.fromR[0] = 40;
    swarms.limit[0] = 8;
    swarms.group[0] = 0;
    for (let i = 0; i < 2; i++) {
      shades.swarm[i] = 0;
      shades.x[i] = (w.state.posX[0] ?? 0) - 400 - i * 12;
      shades.y[i] = w.state.posY[0] ?? 0;
      shades.light[i] = 30;
      shades.full[i] = 30;
    }
    // From schema 7 (PH5.4, DEC-0153): a freed planet whose Held were left, brightening; its
    // defenders' swarm leaning towards group 0; and a second planet held, settled.
    w.state.gloom.planets.set(345_678, {
      shades: 0,
      since: 900,
      freed: true,
      choice: HeldChoice.left,
      lit: 0.2,
      litAt: 900,
    });
    swarms.kind[1] = SwarmKind.defend;
    swarms.from[1] = 234_567;
    swarms.fromX[1] = (w.state.posX[0] ?? 0) + 900;
    swarms.fromY[1] = w.state.posY[0] ?? 0;
    swarms.fromR[1] = 36;
    swarms.limit[1] = 5;
    swarms.group[1] = 0;
    swarms.dx[1] = -1;
    w.state.gloom.planets.set(234_567, { shades: 5, since: 900 });
    const hold = createHold(456_789, (w.state.posX[0] ?? 0) - 2_400, w.state.posY[0] ?? 0, 30);
    hold.phase = HomePhase.home;
    hold.progress = 1;
    hold.settledAt = 900;
    w.state.holds.set(hold.id, hold);
    // From schema 8 (PH5.5, DEC-0154): a planet the Gloom took; a raid on the planet held, warned,
    // one shade there; and one of its sparks out guarding it.
    w.state.gloom.planets.set(567_890, { shades: 4, since: 950, taken: true });
    swarms.kind[2] = SwarmKind.raid;
    swarms.from[2] = 567_890;
    swarms.fromX[2] = hold.x - 3_000;
    swarms.fromY[2] = hold.y;
    swarms.fromR[2] = 32;
    swarms.limit[2] = 6;
    swarms.to[2] = hold.id;
    swarms.toX[2] = hold.x;
    swarms.toY[2] = hold.y;
    swarms.toR[2] = hold.r;
    swarms.warnedAt[2] = 940;
    swarms.near[2] = 1;
    swarms.dx[2] = -1;
    shades.swarm[2] = 2;
    shades.x[2] = hold.x - hold.r - 60;
    shades.y[2] = hold.y;
    shades.light[2] = 30;
    shades.full[2] = 30;
    hold.guards.push(1);
    writeFileSync(file, `${saveToJson(wholeSave(w.state, { ...TAKE, now: 1_767_052_800_000 }))}\n`);
  }

  it('there is a golden save of this build’s schema and section versions', () => {
    expect(existsSync(file)).toBe(true);
    const golden = saveFromJson(readFileSync(file, 'utf8'));
    expect(golden.meta.sections).toEqual(current);
  });

  it('every golden save loads, migrates to this build and plays on with the debug checks', async () => {
    for (let v = 1; v <= SCHEMA_VERSION; v++) {
      const golden = saveFromJson(readFileSync(resolve(GOLDEN, `v${v}.json`), 'utf8'));
      const loaded = await loadWorld(createMemoryStore(golden), ON);
      if (loaded.kind !== 'loaded') throw new Error(`v${v}: ${loaded.kind}`);
      expect(loaded.problems).toEqual([]);
      expect(loaded.state.home.phase).toBe(HomePhase.home);
      const sim = createSim({ tuning: createTuning(), state: loaded.state, checks: true });
      for (let k = 0; k < 240; k++) sim.step();
      expect(sim.halted).toBeUndefined();
    }
  });
});
