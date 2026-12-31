import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import {
  createMemoryStore,
  loadWorld,
  restoreSave,
  saveFromJson,
  saveToJson,
  wholeSave,
} from '../../src/save';
import {
  createGloomList,
  createSim,
  createWorldState,
  type Command,
  type GloomList,
} from '../../src/sim';
import { RING_LOOK0, ROCK_LOOK } from '../../src/sim/rings-field';
import {
  createGloomSite,
  gloomSite,
  MAX_HELD,
  MAX_SHADES,
  shadesAt,
} from '../../src/sim/gloom/sites';
import { createRockList, RockField, START_PLANET_ID, START_PLANET_LOOK } from '../../src/sim/rocks';
import { gloomCover } from '../../src/render/gloom-layer';

/**
 * PH5.2 (GLM-30, GLM-11, GLM-39, GEN-04, DEC-0150): some planets start Gloom-held from the seed,
 * more and stronger farther out; each makes shades up to its limit, worked out from play time;
 * its smoke thickens with the shades it holds; some keep Held sparks; saved.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const ON = (_name: string): boolean => true;
const TAKE = { isEnabled: ON, now: 1_000, created: 0, hz: 120 };

interface Planet {
  id: number;
  d: number;
  r: number;
  ring: number;
  gloom: boolean;
  limit: number;
  light: number;
  held: number;
}

/** Every planet within `screens` of home for a seed, with its Gloom. */
function planets(seed: number, tuning: Tuning, screens: number): Planet[] {
  const half = screens * tuning.field.screen;
  const list = new RockField().gather(
    seed,
    tuning.field,
    -half,
    -half,
    half,
    half,
    0,
    0,
    createRockList(256),
  );
  const site = createGloomSite();
  const out: Planet[] = [];
  for (let k = 0; k < list.count; k++) {
    const x = list.x[k] ?? 0;
    const y = list.y[k] ?? 0;
    const r = list.r[k] ?? 0;
    const id = list.id[k] ?? 0;
    const look = list.look[k] ?? 0;
    gloomSite(seed, tuning, id, x, y, r, look, site);
    if (look === ROCK_LOOK) {
      expect(site.gloom).toBe(false);
      continue;
    }
    out.push({ id, d: Math.hypot(x, y) / tuning.field.screen, r, ...site });
  }
  return out;
}

function world(seed = 7, setup: (t: Tuning) => void = () => undefined, isEnabled = ON) {
  const tuning = createTuning();
  setup(tuning);
  const state = createWorldState(tuning, { seed });
  const sim = createSim({ tuning, state, checks: true, isEnabled });
  const step = (commands: Untimed[] = []) =>
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  /** The Gloom planet nearest home. */
  const nearest = (): GloomList => {
    const out = sim.queries.getGloomNear(0, 0, 40 * tuning.field.screen, createGloomList());
    expect(out.count).toBe(1);
    return out;
  };
  /** Its entry, as the queries see it now. */
  const now = (id: number) => {
    const p = nearest();
    expect(p.id[0]).toBe(id);
    return { shades: p.shades[0] ?? 0, limit: p.limit[0] ?? 0 };
  };
  return { tuning, state, sim, step, run, nearest, now };
}

describe('PH5.2 Gloom planets from the seed (GLM-30, GEN-04)', () => {
  it('are the same for a seed, and differ between seeds', () => {
    const tuning = createTuning();
    const a = planets(7, tuning, 20);
    expect(planets(7, tuning, 20)).toEqual(a);
    const held = (seed: number) =>
      planets(seed, tuning, 20)
        .filter((p) => p.gloom)
        .map((p) => p.id)
        .join();
    expect(held(8)).not.toBe(held(7));
  });

  it('never the start planet, rock-field rocks or a planet within homeClear of home', () => {
    const tuning = createTuning();
    const site = createGloomSite();
    for (const seed of [1, 7, 42]) {
      gloomSite(seed, tuning, START_PLANET_ID, 0, 0, 52, START_PLANET_LOOK, site);
      expect(site.gloom).toBe(false);
      for (const p of planets(seed, tuning, 20)) {
        if (p.d < tuning.gloom.homeClear) expect(p.gloom).toBe(false);
      }
    }
    // A planet that would always be held, but close to home, is not.
    setTuningValue(tuning, 'gloom.chance1', 1);
    gloomSite(1, tuning, 99, 100, 100, 40, RING_LOOK0, site);
    expect(site.gloom).toBe(false);
  });

  it('more of them, with more and stronger shades, farther out', () => {
    const tuning = createTuning();
    const bands = [
      [3, 8],
      [8, 15],
      [15, 40],
    ] as const;
    const stats = bands.map(() => ({ planets: 0, held: 0, shades: 0, light: 0 }));
    for (const seed of [1, 7, 42, 99]) {
      for (const p of planets(seed, tuning, 40)) {
        const b = bands.findIndex(([lo, hi]) => p.d >= lo && p.d < hi);
        const s = stats[b];
        if (!s) continue;
        s.planets++;
        if (!p.gloom) continue;
        s.held++;
        s.shades += p.limit;
        s.light += p.light;
      }
    }
    const share = stats.map((s) => s.held / s.planets);
    const shades = stats.map((s) => s.shades / s.held);
    const light = stats.map((s) => s.light / s.held);
    for (let b = 1; b < bands.length; b++) {
      expect(share[b]).toBeGreaterThan(share[b - 1] ?? 1);
      expect(shades[b]).toBeGreaterThan(shades[b - 1] ?? Infinity);
      expect(light[b]).toBeGreaterThan(light[b - 1] ?? Infinity);
    }
    // Some in ring 2 already, so there is Gloom within reach of a new world.
    expect(stats[0]?.held).toBeGreaterThan(0);
  });

  it('each holds 1 to MAX_SHADES shades, and some keep 1 to MAX_HELD Held (GLM-39)', () => {
    const tuning = createTuning();
    let gloom = 0;
    let held = 0;
    for (const seed of [1, 7, 42]) {
      for (const p of planets(seed, tuning, 40)) {
        if (!p.gloom) {
          expect(p.limit).toBe(0);
          expect(p.held).toBe(0);
          continue;
        }
        gloom++;
        expect(p.limit).toBeGreaterThanOrEqual(1);
        expect(p.limit).toBeLessThanOrEqual(MAX_SHADES);
        expect(p.light).toBeGreaterThan(0);
        if (p.held > 0) {
          held++;
          expect(p.held).toBeLessThanOrEqual(MAX_HELD);
        }
      }
    }
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThan(gloom);
  });
});

describe('PH5.2 shades fill up to the limit (GLM-30)', () => {
  it('shadesAt: full when nothing changed, else one each refill, up to the limit', () => {
    expect(shadesAt(undefined, 12, 999, 120, 30)).toBe(12);
    const thinned = { shades: 1, since: 1200 };
    expect(shadesAt(thinned, 12, 1200, 120, 30)).toBe(1);
    expect(shadesAt(thinned, 12, 1200 + 120 * 29, 120, 30)).toBe(1);
    expect(shadesAt(thinned, 12, 1200 + 120 * 30, 120, 30)).toBe(2);
    expect(shadesAt(thinned, 12, 1200 + 120 * 30 * 5, 120, 30)).toBe(6);
    expect(shadesAt(thinned, 12, 1200 + 120 * 3600 * 24 * 90, 120, 30)).toBe(12);
  });

  it('a Gloom planet starts full; debugGloom leaves it one shade, and it fills again while you play', () => {
    const w = world(7, (t) => setTuningValue(t, 'gloom.refill', 2));
    w.step();
    const id = w.nearest().id[0] ?? 0;
    const { limit } = w.now(id);
    expect(limit).toBeGreaterThan(1);
    expect(w.now(id).shades).toBe(limit);
    w.step([{ t: 'debugGloom', x: 0, y: 0 }]);
    expect(w.now(id).shades).toBe(1);
    w.run(2.05);
    expect(w.now(id).shades).toBe(2);
    w.run(2 * limit);
    expect(w.now(id).shades).toBe(limit);
    expect(w.sim.halted).toBeUndefined();
  });

  it('nothing per step: a step keeps nothing for planets nobody has fought over (DEC-0079)', () => {
    const w = world(7);
    w.run(5);
    // Swarms and shades out (PH5.3) have fixed room, so only `planets` could grow.
    const gloom = wholeSave(w.state, TAKE).sections['gloom'] as { planets: unknown[] };
    expect(gloom.planets).toEqual([]);
  });

  it('with the Gloom switched off it holds no planet (MOD-07)', () => {
    const w = world(7, undefined, (name) => name !== 'gloom');
    w.step([{ t: 'debugGloom', x: 0, y: 0 }]);
    const r = 40 * w.tuning.field.screen;
    expect(w.sim.queries.getGloomPlanets(-r, -r, r, r, 0, createGloomList()).count).toBe(0);
    expect(w.sim.queries.getGloomNear(0, 0, r, createGloomList()).count).toBe(0);
  });
});

describe('PH5.2 the smoke shows how many shades (GLM-11)', () => {
  it('thicker with more shades, full from gloom.fullCover, never gone while one is left', () => {
    const g = createTuning().gloom;
    expect(g.fullCover).toBe(24);
    expect(gloomCover(0, g)).toBe(0);
    expect(gloomCover(1, g)).toBeGreaterThanOrEqual(g.thinnest);
    expect(gloomCover(12, g)).toBeGreaterThan(gloomCover(6, g));
    expect(gloomCover(24, g)).toBe(1);
    expect(gloomCover(60, g)).toBe(1);
  });
});

describe('PH5.2 saved (SAV-01, SAV-02)', () => {
  it('a thinned Gloom planet comes back as it was, and goes on filling', () => {
    const w = world(7, (t) => setTuningValue(t, 'gloom.refill', 2));
    w.step();
    const id = w.nearest().id[0] ?? 0;
    w.step([{ t: 'debugGloom', x: 0, y: 0 }]);
    w.run(2.05);
    const save = saveFromJson(saveToJson(wholeSave(w.state, TAKE)));
    expect((save.sections['gloom'] as { planets: number[][] }).planets).toHaveLength(1);
    const { state: back, problems } = restoreSave(save, ON);
    expect(problems).toEqual([]);
    expect(back.gloom.planets.get(id)?.shades).toBe(1);
    const sim = createSim({ tuning: w.tuning, state: back, checks: true });
    const near = sim.queries.getGloomNear(0, 0, 40 * w.tuning.field.screen, createGloomList());
    expect(near.shades[0]).toBe(2);
  });

  it('a gloom section that does not fit starts fresh, and the rest of the world loads', () => {
    const w = world(7);
    w.step();
    const save = wholeSave(w.state, TAKE);
    save.sections['gloom'] = { planets: [[5, -2, 0]] };
    const { state, problems } = restoreSave(save, ON);
    expect(problems.join()).toMatch(/^gloom:/);
    expect(state.gloom.planets.size).toBe(0);
  });

  it('a schema 4 save loads with every Gloom planet full; the schema 5 golden keeps its one', async () => {
    for (const [v, size] of [
      [4, 0],
      [5, 1],
    ] as const) {
      const golden = saveFromJson(readFileSync(resolve(__dirname, `../saves/v${v}.json`), 'utf8'));
      const loaded = await loadWorld(createMemoryStore(golden), ON);
      if (loaded.kind !== 'loaded') throw new Error(loaded.kind);
      expect(loaded.problems).toEqual([]);
      expect(loaded.state.gloom.planets.size).toBe(size);
    }
  });
});
