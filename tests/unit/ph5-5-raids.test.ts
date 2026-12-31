import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { restoreSave, saveFromJson, saveToJson, wholeSave } from '../../src/save';
import {
  createGloomList,
  createPlanetGloom,
  createRockList,
  createSim,
  createWorldState,
  EventType,
  GloomStatus,
  ROCK_LOOK,
  START_PLANET_ID,
  START_PLANET_LOOK,
  type Command,
} from '../../src/sim';
import { HomePhase, SwarmKind, type SimState } from '../../src/sim/state';

/**
 * PH5.5 (GLM-31, GLM-37, GLM-38, GLM-44, OUT-16, DEC-0154): the Gloom comes for your planets. A
 * raid drifts in slowly, warns you as it enters a planet's light and comes faster; the planet's
 * sparks come out to guard it; with nobody left to defend it the planet is taken, losing its
 * crystals; and the Gloom takes empty planets near you.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;

interface Planet {
  id: number;
  x: number;
  y: number;
  r: number;
  look: number;
}

const EVENTS = [
  EventType.RaidSent,
  EventType.RaidWarned,
  EventType.RaidOver,
  EventType.PlanetTaken,
  EventType.Guarding,
  EventType.Budded,
  EventType.GloomFreed,
];

function world(options: { setup?: (t: Tuning) => void; isEnabled?: (n: string) => boolean } = {}) {
  const tuning = createTuning();
  // No swarms or raids of the Gloom's own: a test asks for what it needs.
  setTuningValue(tuning, 'gloom.swarmChance', 0);
  setTuningValue(tuning, 'gloom.stayGrow', 0);
  setTuningValue(tuning, 'gloom.raidChance', 0);
  setTuningValue(tuning, 'gloom.spreadChance', 0);
  options.setup?.(tuning);
  let state = createWorldState(tuning, { seed: 7 });
  const isEnabled = options.isEnabled ?? ((name: string) => name !== 'healing');
  let sim = createSim({ tuning, state, checks: true, isEnabled });
  let reader = sim.createEventReader(EVENTS);
  const seen: { type: number; spark: number; rock: number; value: number; tick: number }[] = [];
  const step = (commands: Untimed[] = []) => {
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
    reader.open();
    while (reader.next())
      seen.push({
        type: reader.type,
        spark: reader.sparkId,
        rock: reader.rockId,
        value: reader.value,
        tick: sim.queries.getTick(),
      });
  };
  const run = (seconds: number, until?: () => boolean) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) {
      step();
      if (until?.()) return true;
    }
    return false;
  };
  const of = (type: number) => seen.filter((e) => e.type === type);
  step();
  /** The nearest planet to home whose Gloom status is `status`. */
  const find = (status: number): Planet => {
    const rocks = createRockList(256);
    const info = createPlanetGloom();
    for (let half = 3_000; half <= 200_000; half *= 2) {
      sim.queries.getRocks(-half, -half, half, half, 0, rocks);
      let best: Planet | undefined;
      let bestD = Infinity;
      for (let k = 0; k < rocks.count; k++) {
        const p = {
          id: rocks.id[k] ?? 0,
          x: rocks.x[k] ?? 0,
          y: rocks.y[k] ?? 0,
          r: rocks.r[k] ?? 0,
          look: rocks.look[k] ?? 0,
        };
        if (p.id === START_PLANET_ID || p.look === ROCK_LOOK) continue;
        sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, info);
        if (info.status !== status) continue;
        const d = Math.hypot(p.x, p.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) return best;
    }
    throw new Error('no such planet');
  };
  const statusOf = (p: Planet): number =>
    sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, createPlanetGloom()).status;
  const home: Planet = {
    id: START_PLANET_ID,
    x: tuning.field.startPlanetX,
    y: tuning.field.startPlanetY,
    r: tuning.field.startPlanetRadius,
    look: START_PLANET_LOOK,
  };
  /** Settles home with `count` sparks of group 0 and lets it fill to `fill` on its ring. */
  const settleHome = (count: number) => {
    step([{ t: 'putOn', rockId: START_PLANET_ID, group: 0, count, x: home.x, y: home.y }]);
    run(16);
    expect(state.home.phase).toBe(HomePhase.home);
  };
  const raid = (): number => {
    const { kind } = sim.queries.getSwarms();
    for (let s = 0; s < kind.length; s++) if (kind[s] === SwarmKind.raid) return s;
    return -1;
  };
  const reload = () => {
    const { state: fresh, problems } = restoreSave(
      saveFromJson(saveToJson(wholeSave(state, TAKE))),
      TAKE.isEnabled,
    );
    expect(problems).toEqual([]);
    state = fresh;
    sim = createSim({ tuning, state: fresh, checks: true, isEnabled });
    reader = sim.createEventReader(EVENTS);
    return fresh;
  };
  return {
    tuning,
    get state(): SimState {
      return state;
    },
    get sim() {
      return sim;
    },
    step,
    run,
    of,
    find,
    statusOf,
    home,
    settleHome,
    raid,
    reload,
  };
}

/** A raid that comes at once, and a home that buds no guards meanwhile. */
function fastRaidNoBuds(t: Tuning): void {
  setTuningValue(t, 'gloom.shadeSpeed', 400);
  setTuningValue(t, 'gloom.raidSpeed', 400);
  setTuningValue(t, 'gloom.raidSlow', 400);
  setTuningValue(t, 'home.every', 120);
  setTuningValue(t, 'home.firstBud', 60);
}

const TAKE = { isEnabled: (_n: string): boolean => true, now: 1_000, created: 0, hz: 120 };

/** Kinds of the swarm slots (getSwarms gives the arrays). */
function kinds(w: ReturnType<typeof world>): Uint8Array {
  return w.sim.queries.getSwarms().kind as Uint8Array;
}

describe('PH5.5 a raid comes for a planet you hold (GLM-37)', () => {
  it('drifts in slowly, warns you in its light, then comes faster', () => {
    const w = world();
    w.settleHome(3);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    expect(w.of(EventType.RaidSent).length).toBe(1);
    const s = kinds(w).indexOf(SwarmKind.raid);
    expect(s).toBeGreaterThanOrEqual(0);
    const shades = w.sim.queries.getShades();
    const speedOf = (): number => {
      let top = 0;
      for (let i = 0; i < shades.swarm.length; i++) {
        if (shades.swarm[i] !== s) continue;
        top = Math.max(top, Math.hypot(shades.vx[i] ?? 0, shades.vy[i] ?? 0));
      }
      return top;
    };
    w.run(5);
    // Out of the light: no faster than raidSpeed.
    expect(speedOf()).toBeLessThanOrEqual(w.tuning.gloom.raidSpeed + 1e-3);
    expect(w.of(EventType.RaidWarned).length).toBe(0);
    const warned = w.run(600, () => w.of(EventType.RaidWarned).length > 0);
    expect(warned).toBe(true);
    const warn = w.of(EventType.RaidWarned)[0];
    expect(warn?.rock).toBe(START_PLANET_ID);
    expect(w.sim.queries.countRaidsWarned()).toBe(1);
    w.run(0.5);
    const slow = speedOf();
    expect(slow).toBeLessThanOrEqual(w.tuning.gloom.raidSlow + w.tuning.gloom.raidAccel + 1);
    w.run(8);
    expect(speedOf()).toBeGreaterThan(slow + 10);
  });

  it('its sparks come out to guard it as a group, and it buds nothing meanwhile', () => {
    const w = world({ setup: (t) => setTuningValue(t, 'gloom.raidSpeed', 300) });
    w.settleHome(6);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    const out = w.run(600, () => w.of(EventType.Guarding).length > 0);
    expect(out).toBe(true);
    const guard = w.of(EventType.Guarding)[0];
    expect(guard?.rock).toBe(START_PLANET_ID);
    expect(guard?.spark).toBeGreaterThanOrEqual(6);
    expect(w.state.home.ring.length).toBe(0);
    expect(w.state.home.guards.length).toBe(guard?.spark);
    // They are a group, in play, standing off home.
    const g = w.state.group[w.state.home.guards[0] ?? 0] ?? -1;
    expect(g).toBeGreaterThanOrEqual(0);
    expect(g).toBeLessThan(16);
    const budded = w.of(EventType.Budded).length;
    w.run(Math.min(12, w.tuning.home.every + 2), () => w.raid() < 0);
    if (w.raid() >= 0) expect(w.of(EventType.Budded).length).toBe(budded);
  });

  it('beaten off, the raid is over and the guards fly back down', () => {
    const w = world({
      setup: (t) => {
        setTuningValue(t, 'gloom.raidSpeed', 300);
        setTuningValue(t, 'gloom.raidMax', 2);
      },
    });
    w.settleHome(8);
    w.run(40);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    const over = w.run(600, () => w.of(EventType.RaidOver).length > 0);
    expect(over).toBe(true);
    expect(w.of(EventType.RaidOver)[0]?.value).toBe(0);
    expect(w.of(EventType.PlanetTaken).length).toBe(0);
    expect(w.sim.queries.countRaidsWarned()).toBe(0);
    w.run(16);
    expect(w.state.home.guards.length).toBe(0);
    expect(w.state.home.ring.length).toBeGreaterThan(0);
    expect(w.statusOf(w.home)).toBe(GloomStatus.free);
  });

  it('with nobody left to defend it, home is taken: a Gloom planet, its crystals lost', () => {
    const w = world({ setup: fastRaidNoBuds });
    w.settleHome(1);
    // Its one spark comes off and flies away with the rest: nothing guards it.
    w.step([
      { t: 'takeOff', rockId: START_PLANET_ID, count: 1, into: 0, x: w.home.x, y: w.home.y },
    ]);
    w.step([{ t: 'send', group: 0, x: w.home.x + 4_000, y: w.home.y }]);
    w.step([{ t: 'debugCrystal', kind: 0, ring: 1 }]);
    w.step([{ t: 'setCrystal', index: 0, rockId: START_PLANET_ID }]);
    expect(w.state.crystals.set.length).toBe(1);
    w.run(20);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    const taken = w.run(900, () => w.of(EventType.PlanetTaken).length > 0);
    expect(taken).toBe(true);
    const t = w.of(EventType.PlanetTaken)[0];
    expect(t?.rock).toBe(START_PLANET_ID);
    expect(t?.value).toBe(1);
    expect(w.of(EventType.RaidOver).at(-1)?.value).toBe(1);
    w.step();
    expect(w.state.home.phase).toBe(HomePhase.empty);
    expect(w.state.crystals.set.length).toBe(0);
    expect(w.statusOf(w.home)).toBe(GloomStatus.gloom);
    expect(w.state.gloom.planets.get(START_PLANET_ID)?.taken).toBe(true);
    // Nothing goes on it while it is the Gloom's.
    w.step([{ t: 'putOn', rockId: START_PLANET_ID, group: 0, count: 1, x: w.home.x, y: w.home.y }]);
    expect(w.state.home.landing.length).toBe(0);
  });
});

describe('PH5.5 the Gloom takes empty planets near you (GLM-31)', () => {
  it('a raid goes for the empty planet nearest a Gloom planet near your group, and takes it', () => {
    const w = world({
      setup: (t) => {
        setTuningValue(t, 'gloom.spreadChance', 1);
        setTuningValue(t, 'gloom.raidSpeed', 400);
        setTuningValue(t, 'gloom.raidReach', 40);
        setTuningValue(t, 'gloom.spreadReach', 20);
      },
    });
    const sent = w.run(30, () => w.of(EventType.RaidSent).length > 0);
    expect(sent).toBe(true);
    const target = w.of(EventType.RaidSent)[0]?.rock ?? 0;
    expect(target).not.toBe(START_PLANET_ID);
    w.run(900, () => w.of(EventType.PlanetTaken).some((e) => e.rock === target));
    const t = w.of(EventType.PlanetTaken).find((e) => e.rock === target);
    expect(t?.value).toBe(0);
    expect(w.state.gloom.planets.get(target)?.taken).toBe(true);
    // No warning for a planet that wasn't yours.
    expect(w.of(EventType.RaidWarned).length).toBe(0);
  });
});

describe('PH5.5 a planet the Gloom took is a Gloom planet like any other (GLM-31, GLM-33)', () => {
  it('makes shades up to a limit, and can be attacked and freed back', () => {
    const w = world({ setup: fastRaidNoBuds });
    w.settleHome(1);
    w.step([
      { t: 'takeOff', rockId: START_PLANET_ID, count: 1, into: 0, x: w.home.x, y: w.home.y },
    ]);
    w.step([{ t: 'send', group: 0, x: w.home.x + 4_000, y: w.home.y }]);
    w.run(20);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    w.run(900, () => w.of(EventType.PlanetTaken).length > 0);
    expect(w.statusOf(w.home)).toBe(GloomStatus.gloom);
    // It fills from play time like a Gloom planet from the seed.
    const list = w.sim.queries.getGloomPlanets(
      w.home.x,
      w.home.y,
      w.home.x,
      w.home.y,
      1,
      createGloomList(16),
    );
    let k = 0;
    while (k < list.count && list.id[k] !== START_PLANET_ID) k++;
    expect(k).toBeLessThan(list.count);
    const had = list.shades[k] ?? 0;
    expect(list.limit[k] ?? 0).toBeGreaterThan(0);
    w.run(w.tuning.gloom.refill + 1);
    const again = w.sim.queries.getGloomPlanets(
      w.home.x,
      w.home.y,
      w.home.x,
      w.home.y,
      1,
      createGloomList(16),
    );
    let j = 0;
    while (j < again.count && again.id[j] !== START_PLANET_ID) j++;
    expect(again.shades[j] ?? 0).toBe(Math.min(list.limit[k] ?? 0, had + 1));
    // Attacked with the group that left, its shades come out; with the last gone it is freed,
    // and home can be settled again.
    w.step([
      { t: 'attack', group: 0, count: 100, rockId: START_PLANET_ID, x: w.home.x, y: w.home.y },
    ]);
    const freed = w.run(600, () =>
      w.of(EventType.GloomFreed).some((e) => e.rock === START_PLANET_ID),
    );
    expect(freed).toBe(true);
    expect(w.statusOf(w.home)).toBe(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: START_PLANET_ID, group: 0, count: 1, x: w.home.x, y: w.home.y }]);
    expect(w.state.home.landing.length).toBe(1);
  });
});

describe('PH5.5 raids are saved and the same after a load (SIM-02, SAV)', () => {
  it('a raid on its way loads and plays on exactly as it would have', () => {
    const setup = (t: Tuning) => setTuningValue(t, 'gloom.raidSpeed', 300);
    const a = world({ setup });
    const b = world({ setup });
    for (const w of [a, b]) {
      w.settleHome(4);
      w.run(10);
      w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
      w.run(6);
    }
    b.reload();
    a.run(20);
    b.run(20);
    const sa = a.sim.queries.getShades();
    const sb = b.sim.queries.getShades();
    expect(Array.from(sb.swarm)).toEqual(Array.from(sa.swarm));
    expect(Array.from(sb.x)).toEqual(Array.from(sa.x));
    expect(Array.from(b.state.home.guards)).toEqual(Array.from(a.state.home.guards));
    expect(Array.from(b.sim.queries.getSwarms().warnedAt)).toEqual(
      Array.from(a.sim.queries.getSwarms().warnedAt),
    );
  });
});

describe('PH5.5 raids set out on their own, by chance, and only with the Gloom on (GLM-38, MOD-07)', () => {
  it('a planet you hold near a Gloom planet draws a raid by raidChance', () => {
    const w = world({
      setup: (t) => {
        setTuningValue(t, 'gloom.raidChance', 1);
        setTuningValue(t, 'gloom.raidReach', 40);
      },
    });
    w.settleHome(2);
    w.run(12);
    expect(w.of(EventType.RaidSent).some((e) => e.rock === START_PLANET_ID)).toBe(true);
    // One at a time on a planet.
    w.run(30);
    expect(w.of(EventType.RaidSent).filter((e) => e.rock === START_PLANET_ID).length).toBe(1);
  });

  it('with the Gloom off, nothing raids and home stays yours', () => {
    const w = world({
      isEnabled: (n) => n !== 'healing' && n !== 'gloom',
      setup: (t) => {
        setTuningValue(t, 'gloom.raidChance', 1);
        setTuningValue(t, 'gloom.spreadChance', 1);
        setTuningValue(t, 'gloom.raidReach', 40);
      },
    });
    w.settleHome(2);
    w.step([{ t: 'debugRaid', x: w.home.x, y: w.home.y }]);
    w.run(30);
    expect(w.of(EventType.RaidSent).length).toBe(0);
    expect(w.sim.queries.countRaidsWarned()).toBe(0);
    expect(w.state.home.phase).toBe(HomePhase.home);
  });
});
