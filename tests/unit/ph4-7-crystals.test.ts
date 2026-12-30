import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createMemoryStore, loadWorld, restoreSave, saveFromJson, wholeSave } from '../../src/save';
import {
  createLeaderSummary,
  createRockList,
  createSim,
  EventType,
  type Command,
} from '../../src/sim';
import { BoostedTuning, crystalGives, sumBoosts } from '../../src/sim/crystals/boosts';
import {
  createRockSite,
  rockId,
  RockSites,
  siteOfRock,
  type RockSite,
} from '../../src/sim/crystals/sites';
import { createGlowRockList } from '../../src/sim/queries';
import { START_PLANET_ID } from '../../src/sim/rocks';
import {
  createState,
  CrystalKind,
  HELD,
  HomePhase,
  noBoosts,
  type SetCrystal,
} from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * PH4.7 (PRG-09, DEC-0127, DEC-0128, mockup UI-021 rev 2): glowing rocks, mined by groups of
 * sparks sharing out about `crystals.perRock` to a rock; crystals into your stores, set for good
 * into home, and what they give.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const ON = (_name: string): boolean => true;

function world(sparks = 31, setup: (t: Tuning) => void = () => undefined, isEnabled = ON) {
  const tuning = emptySpace(createTuning());
  setTuningValue(tuning, 'field.startPlanetRadius', 52);
  setup(tuning);
  const state = createState({
    sparks,
    seed: 9,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  const sim = createSim({ tuning, state, checks: true, isEnabled });
  const reader = sim.createEventReader([
    EventType.MineOn,
    EventType.MineOff,
    EventType.RockMined,
    EventType.CrystalSet,
    EventType.Landed,
    EventType.HomeSettled,
  ]);
  const seen: { type: number; spark: number; rock: number; value: number }[] = [];
  const step = (commands: Untimed[] = []) => {
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
    reader.open();
    while (reader.next())
      seen.push({
        type: reader.type,
        spark: reader.sparkId,
        rock: reader.rockId,
        value: reader.value,
      });
  };
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  const of = (type: number) => seen.filter((e) => e.type === type);
  const until = (done: () => boolean, seconds = 120) => {
    for (let k = 0; k < seconds * tuning.sim.hz && !done(); k++) step();
    expect(done()).toBe(true);
  };
  /** The nearest group of glowing rocks to where you start with at least `rocks` rocks. */
  const nearestSite = (rocks = 1): RockSite => {
    const r = 9000;
    const list = sim.queries.getRockSites(-r, -r, r, r, createGlowRockList());
    let best: RockSite | undefined;
    for (let k = 0; k < list.count; k++) {
      const s = sim.queries.getRockSite(list.site[k] ?? 0, createRockSite());
      if (s.count < rocks) continue;
      if (!best || Math.hypot(s.x, s.y) < Math.hypot(best.x, best.y)) best = s;
    }
    if (!best) throw new Error('no glowing rocks');
    return best;
  };
  /** Jumps your flock beside group of rocks `site`, and lets it settle. */
  const goTo = (site: RockSite) => {
    step([{ t: 'debugJump', x: site.x, y: site.y + 120 }]);
    run(0.5);
  };
  return { tuning, sim, state, step, run, of, until, nearestSite, goTo, seen };
}

describe('PH4.7 glowing rocks: where they are (DEC-0127)', () => {
  it('are the same for a seed, and differ between seeds', () => {
    const tuning = createTuning();
    const a = new RockSites();
    const b = new RockSites();
    for (let cx = -3; cx <= 3; cx++) {
      for (let cy = -3; cy <= 3; cy++) {
        const s1 = a.site(7, tuning, cx, cy, createRockSite());
        const s2 = b.site(7, tuning, cx, cy, createRockSite());
        expect(s2).toEqual(s1);
      }
    }
    const differ = [8, 9, 10].some((seed) => {
      const s = b.site(seed, tuning, 1, 0, createRockSite());
      const t = a.site(7, tuning, 1, 0, createRockSite());
      return s.real !== t.real || s.x !== t.x || s.count !== t.count;
    });
    expect(differ).toBe(true);
  });

  it('never at home; each group has rocksMin to rocksMax rocks, a crystal kind or nothing, and lies clear of planets', () => {
    const tuning = createTuning();
    const planets = createRockList();
    let real = 0;
    let held = 0;
    let rocks = 0;
    for (const seed of [3, 11, 29]) {
      const sites = new RockSites();
      const sim = createSim({ tuning, sparks: 4, seed });
      expect(sites.site(seed, tuning, 0, 0, createRockSite()).real).toBe(false);
      for (let cx = -6; cx <= 6; cx++) {
        for (let cy = -6; cy <= 6; cy++) {
          const s = sites.site(seed, tuning, cx, cy, createRockSite());
          if (!s.real) continue;
          real++;
          expect(s.count).toBeGreaterThanOrEqual(tuning.crystals.rocksMin);
          expect(s.count).toBeLessThanOrEqual(tuning.crystals.rocksMax);
          expect(s.ring).toBeGreaterThanOrEqual(1);
          for (let k = 0; k < s.count; k++) {
            rocks++;
            const kind = s.kind[k] ?? -1;
            expect(kind).toBeGreaterThanOrEqual(-1);
            expect(kind).toBeLessThan(6);
            if (kind >= 0) held++;
            const x = s.rx[k] ?? 0;
            const y = s.ry[k] ?? 0;
            const r = s.rr[k] ?? 0;
            sim.queries.getRocks(x - 400, y - 400, x + 400, y + 400, 0, planets);
            for (let p = 0; p < planets.count; p++) {
              const d = Math.hypot((planets.x[p] ?? 0) - x, (planets.y[p] ?? 0) - y);
              expect(d - (planets.r[p] ?? 0) - r).toBeGreaterThan(0);
            }
          }
        }
      }
    }
    expect(real).toBeGreaterThan(60);
    // About holdChance of rocks hold a crystal.
    expect(held / rocks).toBeGreaterThan(tuning.crystals.holdChance - 0.15);
    expect(held / rocks).toBeLessThan(tuning.crystals.holdChance + 0.15);
  });

  it('farther out is a higher ring, with bigger rocks', () => {
    const tuning = createTuning();
    const sites = new RockSites();
    const near: RockSite[] = [];
    const far: RockSite[] = [];
    for (let cx = -12; cx <= 12; cx++) {
      for (let cy = -12; cy <= 12; cy++) {
        const s = sites.site(5, tuning, cx, cy, createRockSite());
        if (!s.real) continue;
        (Math.hypot(cx, cy) < 3 ? near : Math.hypot(cx, cy) > 10 ? far : []).push(s);
      }
    }
    const mean = (l: RockSite[], f: (s: RockSite) => number) =>
      l.reduce((a, s) => a + f(s), 0) / l.length;
    expect(mean(far, (s) => s.ring)).toBeGreaterThan(mean(near, (s) => s.ring));
    expect(mean(far, (s) => s.rr[0] ?? 0)).toBeGreaterThan(mean(near, (s) => s.rr[0] ?? 0));
  });

  it('a tap finds the group of rocks it is on, and not one mined out', () => {
    const { sim, nearestSite } = world();
    const s = nearestSite();
    expect(sim.queries.getRockSiteAt(s.rx[0] ?? 0, s.ry[0] ?? 0, 10)).toBe(s.id);
    expect(sim.queries.getRockSiteAt(s.x + 5000, s.y, 10)).toBe(-1);
    expect(siteOfRock(rockId(s.id, 3))).toBe(s.id);
  });
});

describe('PH4.7 mining (DEC-0127)', () => {
  it('sparks share out about perRock to a rock, mine them all, put crystals in the stores, then rejoin their group', () => {
    const { tuning, sim, step, of, until, nearestSite, goTo } = world(31);
    const s = nearestSite(3);
    goTo(s);
    step([{ t: 'mine', site: s.id, groups: [0] }]);
    // The whole group goes, its leader too (DEC-0133): 31 sparks, so three rocks at once.
    expect(of(EventType.MineOn)).toHaveLength(31);
    const arrays = sim.queries.getSparkArrays();
    for (const e of of(EventType.MineOn)) expect(arrays.group[e.spark]).toBe(HELD);
    const job = sim.queries.getCrystals().jobs[0];
    expect(job?.site).toBe(s.id);
    const rocksOpen = new Set(job?.miners.map((m) => m.rock));
    expect(rocksOpen.size).toBe(Math.min(s.count, Math.floor(31 / tuning.crystals.perRock)));
    // With every spark away its group keeps its slot, with no leader, for them to come back to.
    step();
    expect(sim.queries.getCrystals().jobs.length).toBe(1);
    expect(sim.queries.getGroupName(0)).toBe('Vega');
    expect(sim.queries.getLeader(createLeaderSummary()).index).toBe(-1);
    until(() => sim.queries.getCrystals().jobs.length === 0, 200);
    const mined = of(EventType.RockMined);
    expect(mined).toHaveLength(s.count);
    for (let k = 0; k < s.count; k++) {
      expect(sim.queries.getCrystals().mined.has(rockId(s.id, k))).toBe(true);
      expect(mined.find((e) => e.rock === rockId(s.id, k))?.value).toBe(s.kind[k]);
    }
    const found = Array.from(s.kind.subarray(0, s.count)).filter((k) => k >= 0);
    expect(sim.queries.getCrystals().stores.map((c) => c.kind)).toEqual(
      mined.filter((e) => e.value >= 0).map((e) => e.value),
    );
    expect(sim.queries.getCrystals().stores).toHaveLength(found.length);
    for (const c of sim.queries.getCrystals().stores) expect(c.ring).toBe(s.ring);
    expect(of(EventType.MineOff)).toHaveLength(31);
    step();
    let inGroup = 0;
    for (let i = 0; i < sim.queries.getSparkCount(); i++) if (arrays.group[i] === 0) inGroup++;
    expect(inGroup).toBe(31);
    // Back, the group has a leader again, one of them.
    expect(sim.queries.getLeader(createLeaderSummary()).index).toBeGreaterThanOrEqual(0);
    expect(sim.queries.getRocksMined(s.id)).toBe(s.count);
    // Mined out: a tap finds nothing there, and mining it again does nothing.
    expect(sim.queries.getRockSiteAt(s.rx[0] ?? 0, s.ry[0] ?? 0, 5)).toBe(-1);
    step([{ t: 'mine', site: s.id, groups: [0] }]);
    expect(sim.queries.getCrystals().jobs).toHaveLength(0);
  });

  it('a rock takes perRock × mineTime spark-seconds', () => {
    const { tuning, sim, step, of, until, nearestSite, goTo } = world(10);
    const s = nearestSite(1);
    goTo(s);
    step([{ t: 'mine', site: s.id, groups: [0] }]);
    const t0 = sim.queries.getSimSeconds();
    until(() => of(EventType.RockMined).length > 0, 120);
    const took = sim.queries.getSimSeconds() - t0;
    // Ten sparks on one rock: about mineTime, plus the flight in.
    expect(took).toBeGreaterThan(tuning.crystals.mineTime * 0.95);
    expect(took).toBeLessThan(tuning.crystals.mineTime + tuning.crystals.landMax + 0.5);
  });

  it('a group sent to mine that never arrives is dropped after waitTime', () => {
    const { tuning, sim, step, run, nearestSite } = world(11, (t) =>
      setTuningValue(t, 'crystals.waitTime', 3),
    );
    const s = nearestSite();
    step([{ t: 'mine', site: s.id, groups: [0] }]);
    expect(sim.queries.getCrystals().jobs[0]?.wait).toHaveLength(1);
    run(tuning.crystals.waitTime + 0.5);
    expect(sim.queries.getCrystals().jobs).toHaveLength(0);
  });

  it('two runs with the same commands end the same (deterministic)', () => {
    const end = () => {
      const w = world(21);
      const s = w.nearestSite(2);
      w.goTo(s);
      w.step([{ t: 'mine', site: s.id, groups: [0] }]);
      w.run(20);
      const a = w.sim.queries.getSparkArrays();
      return JSON.stringify({
        x: Array.from(a.posX.subarray(0, 21)),
        c: w.sim.queries.getCrystals().jobs.map((j) => [j.progress, j.miners.map((m) => m.rock)]),
        s: w.sim.queries.getCrystals().stores,
      });
    };
    expect(end()).toEqual(end());
  });

  it('MOD-07: with crystals off, mining does nothing and the game plays on', () => {
    const { sim, step, run, nearestSite, goTo } = world(11, undefined, (n) => n !== 'crystals');
    const s = nearestSite();
    goTo(s);
    step([{ t: 'mine', site: s.id, groups: [0] }]);
    run(2);
    expect(sim.queries.getCrystals().jobs).toHaveLength(0);
    expect(sim.halted).toBeUndefined();
  });
});

describe('PH4.7 crystals: stores, set into home, what they give (DEC-0127)', () => {
  const settle = (w: ReturnType<typeof world>) => {
    w.step([{ t: 'putOn', rockId: START_PLANET_ID, group: 0, count: 1 }]);
    w.until(() => w.sim.queries.getHome().phase === HomePhase.home, 60);
  };

  it('a crystal is set only into a settled home, leaves the stores for good, and its boost is in the tuning', () => {
    const w = world(11);
    const { sim, step, of, tuning } = w;
    step([{ t: 'debugCrystal', kind: CrystalKind.speed, ring: 2 }]);
    expect(sim.queries.getCrystals().stores).toEqual([{ kind: CrystalKind.speed, ring: 2 }]);
    // Not yet home: refused.
    step([{ t: 'setCrystal', index: 0, rockId: START_PLANET_ID }]);
    expect(sim.queries.getCrystals().set).toHaveLength(0);
    settle(w);
    step([{ t: 'setCrystal', index: 0, rockId: 12345 }]);
    expect(sim.queries.getCrystals().set).toHaveLength(0);
    step([{ t: 'setCrystal', index: 0, rockId: START_PLANET_ID }]);
    expect(sim.queries.getCrystals().stores).toHaveLength(0);
    expect(sim.queries.getCrystals().set).toEqual([
      { kind: CrystalKind.speed, ring: 2, planet: START_PLANET_ID },
    ]);
    expect(of(EventType.CrystalSet).map((e) => e.value)).toEqual([CrystalKind.speed]);
    const give = (tuning.crystals.first / 100) * tuning.crystals.farther;
    expect(sim.queries.getCrystals().boosts.speed).toBeCloseTo(give, 9);
    expect(sim.queries.getTuning().lead.topSpeed).toBeCloseTo(tuning.lead.topSpeed * (1 + give), 6);
    expect(sim.queries.getTuning().lead.kick).toBeCloseTo(tuning.lead.kick * (1 + give), 6);
    // The live tuning itself is untouched.
    expect(tuning.lead.topSpeed).toBe(createTuning().lead.topSpeed);
  });

  it('Holds more lets home hold more sparks; Makes faster makes it bud sooner', () => {
    const w = world(11);
    settle(w);
    const { sim, step, tuning } = w;
    step([
      { t: 'debugCrystal', kind: CrystalKind.holds, ring: 1 },
      { t: 'debugCrystal', kind: CrystalKind.buds, ring: 1 },
    ]);
    step([{ t: 'setCrystal', index: 0, rockId: START_PLANET_ID }]);
    step([{ t: 'setCrystal', index: 0, rockId: START_PLANET_ID }]);
    const boosted = sim.queries.getTuning();
    expect(boosted.home.holds).toBe(tuning.home.holds + Math.round(tuning.crystals.holdsFirst));
    expect(boosted.home.every).toBeCloseTo(
      tuning.home.every / (1 + tuning.crystals.budsFirst / 100),
      6,
    );
  });

  it('crystals give more each ring out, with no ceiling, and add up', () => {
    const ct = createTuning().crystals;
    const at = (ring: number) => crystalGives({ kind: CrystalKind.sight, ring }, ct);
    expect(at(1)).toBeCloseTo(ct.first / 100, 9);
    expect(at(3) / at(2)).toBeCloseTo(ct.farther, 9);
    expect(at(12)).toBeGreaterThan(at(11));
    const set: SetCrystal[] = [
      { kind: CrystalKind.sight, ring: 1, planet: START_PLANET_ID },
      { kind: CrystalKind.sight, ring: 2, planet: START_PLANET_ID },
      { kind: CrystalKind.holds, ring: 1, planet: 999 },
    ];
    const b = sumBoosts(set, ct, noBoosts());
    expect(b.sight).toBeCloseTo(at(1) + at(2), 9);
    // A planet crystal counts only for the planet it is in (home, for now).
    expect(b.holds).toBe(0);
  });

  it('BoostedTuning: the live tuning itself with no boosts; with boosts a view that follows live changes', () => {
    const tuning = createTuning();
    const view = new BoostedTuning();
    expect(view.get(tuning, noBoosts())).toBe(tuning);
    const b = { ...noBoosts(), tough: 0.1, sight: 0.2, light: 0.25 };
    const t = view.get(tuning, b);
    expect(t).not.toBe(tuning);
    expect(t.send.safeSpeed).toBeCloseTo(tuning.send.safeSpeed * 1.1, 9);
    expect(t.impact.soft).toBeCloseTo(tuning.impact.soft * 1.1, 9);
    expect(t.impact.hard).toBeCloseTo(tuning.impact.hard * 1.1, 9);
    expect(t.sight.reach).toBeCloseTo(tuning.sight.reach * 1.2, 9);
    // DEC-0132: Light raises the limit, and hits take what they always did.
    expect(t.light.limit).toBeCloseTo(tuning.light.limit * 1.25, 9);
    expect(t.impact.lossPerOverspeed).toBe(tuning.impact.lossPerOverspeed);
    expect(t.flock).toBe(tuning.flock);
    setTuningValue(tuning, 'send.safeSpeed', 100);
    expect(view.get(tuning, b).send.safeSpeed).toBeCloseTo(110, 9);
  });
});

describe('PH4.7 save: the crystals section (SAV-11, DEC-0127)', () => {
  it('stores, crystals set, rocks mined and a job under way round trip, and the boosts come back', () => {
    const w = world(31);
    const s = w.nearestSite(3);
    w.goTo(s);
    w.step([
      { t: 'debugCrystal', kind: CrystalKind.light, ring: 3 },
      { t: 'mine', site: s.id, groups: [0] },
    ]);
    w.run(4);
    w.sim.queries.getCrystals().set.push({ kind: CrystalKind.tough, ring: 2, planet: 7 });
    const before = w.sim.queries.getCrystals();
    const save = wholeSave(w.state, { isEnabled: ON, now: 1, created: 0, hz: 120 });
    const { state, problems } = restoreSave(save, ON);
    expect(problems).toEqual([]);
    const after = state.crystals;
    expect(after.stores).toEqual(before.stores);
    expect(after.set).toEqual(before.set);
    expect(after.mined.ids()).toEqual(before.mined.ids());
    expect(after.jobs).toEqual(before.jobs);
    const sim = createSim({ tuning: w.tuning, state, checks: true });
    sim.step();
    expect(sim.queries.getCrystals().boosts.tough).toBeGreaterThan(0);
    for (let k = 0; k < 600; k++) sim.step();
    expect(sim.halted).toBeUndefined();
  });

  it('a crystals section that does not fit starts fresh, and the rest of the world loads', () => {
    const w = world(11);
    w.step([{ t: 'debugCrystal', kind: 9, ring: 1 }]);
    const save = wholeSave(w.state, { isEnabled: ON, now: 1, created: 0, hz: 120 });
    save.sections['crystals'] = { mined: [], jobs: [], stores: [[42, 1]], set: [] };
    const { state, problems } = restoreSave(save, ON);
    expect(problems.join()).toMatch(/^crystals:/);
    expect(state.crystals.stores).toEqual([]);
  });

  it('the schema 2 golden save loads with its crystals; Holds more counts for home', async () => {
    const golden = saveFromJson(readFileSync(resolve(__dirname, '../saves/v2.json'), 'utf8'));
    const loaded = await loadWorld(createMemoryStore(golden), ON);
    if (loaded.kind !== 'loaded') throw new Error(loaded.kind);
    expect(loaded.state.crystals.stores).toEqual([{ kind: CrystalKind.speed, ring: 2 }]);
    const tuning = createTuning();
    const sim = createSim({ tuning, state: loaded.state, checks: true });
    sim.step();
    expect(sim.queries.getTuning().home.holds).toBe(
      tuning.home.holds + Math.round(tuning.crystals.holdsFirst),
    );
  });
});
