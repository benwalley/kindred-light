import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { restoreSave, saveFromJson, saveToJson, wholeSave } from '../../src/save';
import {
  createGloomList,
  createSim,
  createWorldState,
  EventType,
  SHADE_ROOM,
  SWARM_ROOM,
  SwarmKind,
  type Command,
} from '../../src/sim';
import { shadesAt } from '../../src/sim/gloom/sites';
import type { SimState } from '../../src/sim/state';

/**
 * PH5.3 (LGT-30 to LGT-33, GLM-32, GLM-35, DEC-0136, DEC-0140, DEC-0141, DEC-0151): sparks and
 * shades meet and drain each other's light, both ways and not one for one; small swarms leave
 * Gloom planets near your groups and hunt them, more the longer a group stays in one place; a
 * swarm gives up and goes home; all of it saved, and nothing per step grows with the world.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const ON = (_name: string): boolean => true;
const TAKE = { isEnabled: ON, now: 1_000, created: 0, hz: 120 };

interface WorldOptions {
  seed?: number;
  sparks?: number;
  setup?: (t: Tuning) => void;
  isEnabled?: (name: string) => boolean;
  /** Leave the Gloom's own swarms on (off by default, so a test places its own). */
  swarms?: boolean;
}

function world(options: WorldOptions = {}) {
  const tuning = createTuning();
  if (!options.swarms) {
    setTuningValue(tuning, 'gloom.swarmChance', 0);
    setTuningValue(tuning, 'gloom.stayGrow', 0);
  }
  options.setup?.(tuning);
  const state = createWorldState(tuning, {
    seed: options.seed ?? 7,
    ...(options.sparks === undefined ? {} : { sparks: options.sparks }),
  });
  // Nothing heals these sparks unless a test wants it (healing is its own system).
  const isEnabled = options.isEnabled ?? ((name: string) => name !== 'healing');
  const sim = createSim({ tuning, state, checks: true, isEnabled });
  const events = sim.createEventReader([
    EventType.SwarmSent,
    EventType.ShadeOut,
    EventType.SparkOut,
  ]);
  const seen = { swarms: 0, shadesOut: 0, sparksOut: 0, swarmTicks: [] as number[] };
  const step = (commands: Untimed[] = []) => {
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
    events.open();
    while (events.next()) {
      if (events.type === EventType.SwarmSent) {
        seen.swarms++;
        seen.swarmTicks.push(events.tick);
      } else if (events.type === EventType.ShadeOut) seen.shadesOut++;
      else seen.sparksOut++;
    }
  };
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  return { tuning, state, sim, step, run, seen };
}

/**
 * A swarm in slot `s` hunting group `group`, from a planet holding `limit` a screen or so off:
 * well within `gloom.leash`, so it doesn't give up for being too far.
 */
function swarm(state: SimState, s: number, group: number, limit = 10): void {
  const w = state.gloom.swarms;
  w.kind[s] = SwarmKind.hunt;
  w.from[s] = 123;
  w.fromX[s] = -1_500;
  w.fromY[s] = -1_500;
  w.fromR[s] = 40;
  w.limit[s] = limit;
  w.group[s] = group;
  w.calm[s] = 0;
}

/** Shade slot `i` in swarm `s` at (`x`, `y`) with `light` of `full`. */
function shade(
  state: SimState,
  i: number,
  s: number,
  x: number,
  y: number,
  light = 30,
  full = light,
) {
  const sh = state.gloom.shades;
  sh.swarm[i] = s;
  sh.x[i] = x;
  sh.y[i] = y;
  sh.vx[i] = 0;
  sh.vy[i] = 0;
  sh.light[i] = light;
  sh.full[i] = full;
  sh.foe[i] = -1;
}

const shadesOut = (state: SimState): number =>
  Array.from(state.gloom.shades.swarm).filter((s) => s >= 0).length;

describe('PH5.3 a fight drains both ways (LGT-30, LGT-33, DEC-0141)', () => {
  it('one on one, a spark and a shade in reach lock and each lose gloom.drain a second', () => {
    const w = world({ sparks: 1 });
    const { state, tuning } = w;
    expect(tuning.gloom.drain).toBe(1.5);
    swarm(state, 0, 0);
    shade(state, 0, 0, (state.posX[0] ?? 0) + 30, state.posY[0] ?? 0, 30);
    w.run(4);
    expect(state.gloom.shades.foe[0]).toBe(0);
    // Both lose every step: the spark's loss is asked of Light, which runs after the Gloom (MOD-02).
    expect(state.gloom.shades.light[0]).toBeCloseTo(30 - 1.5 * 4, 1);
    expect(state.light[0]).toBeCloseTo(100 - 1.5 * 4, 1);
    // The renderer's beam: this pair is a duel.
    const duels = w.sim.queries.getDuels();
    expect(duels.count).toBe(1);
    expect([duels.spark[0], duels.shade[0]]).toEqual([0, 0]);
  });

  it('a spark drains a shade gloom.worth times as fast (LGT-31)', () => {
    const w = world({ sparks: 1, setup: (t) => setTuningValue(t, 'gloom.worth', 2) });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 30, 0, 30);
    w.run(4);
    expect(w.state.gloom.shades.light[0]).toBeCloseTo(30 - 1.5 * 2 * 4, 1);
    expect(w.state.light[0]).toBeCloseTo(100 - 1.5 * 4, 1);
  });

  it('outnumbering wins sooner: spare sparks in reach drain the shade too (LGT-33)', () => {
    const w = world({ sparks: 3, setup: (t) => setTuningValue(t, 'flock.startRadius', 6) });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, (w.state.posX[0] ?? 0) + 20, w.state.posY[0] ?? 0, 30);
    w.run(2);
    const shadeLost = 30 - (w.state.gloom.shades.light[0] ?? 0);
    const sparksLost = [0, 1, 2].reduce((sum, i) => sum + 100 - (w.state.light[i] ?? 0), 0);
    // Three drain it; it drains only the one it locked onto.
    expect(shadeLost).toBeGreaterThan(2.5 * 1.5 * 2);
    expect(sparksLost).toBeLessThan(1.5 * 2 + 0.1);
    expect(w.sim.queries.getDuels().count).toBe(3);
  });

  it('at most gloom.gang spare sparks drain one shade, besides the one it is on (LGT-33)', () => {
    const w = world({ sparks: 8, setup: (t) => setTuningValue(t, 'flock.startRadius', 6) });
    expect(w.tuning.gloom.gang).toBe(2);
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, (w.state.posX[0] ?? 0) + 20, w.state.posY[0] ?? 0, 30);
    w.run(2);
    // Eight in reach, but only 1 + gang drain it, and the beams show just those.
    expect(30 - (w.state.gloom.shades.light[0] ?? 0)).toBeCloseTo(3 * 1.5 * 2, 0);
    expect(w.sim.queries.getDuels().count).toBe(3);
  });

  it('shades coming into a group share the sparks out, one to a spark before doubling up', () => {
    const w = world({ sparks: 24 });
    swarm(w.state, 0, 0);
    const lx = w.state.posX[0] ?? 0;
    const ly = w.state.posY[0] ?? 0;
    for (let i = 0; i < 6; i++) shade(w.state, i, 0, lx + 300 + i * 4, ly - 200, 1_000);
    w.run(10);
    const foes = [0, 1, 2, 3, 4, 5].map((i) => w.state.gloom.shades.foe[i] ?? -1);
    expect(foes.every((f) => f >= 0)).toBe(true);
    expect(new Set(foes).size).toBe(6);
  });

  it('several shades on one spark drain it that many times as fast', () => {
    const w = world({ sparks: 1 });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 25, 0, 30);
    shade(w.state, 1, 0, -25, 0, 30);
    w.run(2);
    expect(w.state.light[0]).toBeCloseTo(100 - 2 * 1.5 * 2, 0);
    // The spark drains only one of them back.
    const lost = [0, 1].map((i) => 30 - (w.state.gloom.shades.light[i] ?? 0));
    expect((lost[0] ?? 0) + (lost[1] ?? 0)).toBeCloseTo(1.5 * 2, 1);
  });

  it('moving out of reach ends it: past gloom.breakAt the lock breaks and the draining stops', () => {
    const w = world({ sparks: 1 });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 30, 0, 30);
    w.run(1);
    expect(w.state.gloom.shades.foe[0]).toBe(0);
    // The shade is carried off past breakAt.
    w.state.gloom.shades.x[0] = 30 + w.tuning.gloom.breakAt + 200;
    w.step();
    expect(w.state.gloom.shades.foe[0]).toBe(-1);
    const shadeLight = w.state.gloom.shades.light[0] ?? 0;
    w.step();
    const sparkLight = w.state.light[0] ?? 0;
    w.run(1);
    expect(w.state.light[0]).toBe(sparkLight);
    expect(w.state.gloom.shades.light[0]).toBe(shadeLight);
  });

  it('the one whose light runs out goes out: a shade with ShadeOut, a spark with SparkOut (LGT-04)', () => {
    const w = world({ sparks: 1 });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 30, 0, 3);
    w.run(3);
    expect(w.seen.shadesOut).toBe(1);
    expect(w.state.gloom.shades.swarm[0]).toBe(-1);
    // Its swarm, with none left, frees its slot.
    expect(w.state.gloom.swarms.kind[0]).toBe(SwarmKind.free);

    const v = world({ sparks: 1 });
    v.state.light[0] = 2;
    swarm(v.state, 0, 0);
    shade(v.state, 0, 0, 30, 0, 50);
    v.run(3);
    expect(v.seen.sparksOut).toBe(1);
    expect(v.state.gloom.shades.foe[0]).toBe(-1);
    expect(v.state.gloom.shades.light[0]).toBeGreaterThan(45);
  });

  it('a waiting spark fights a shade that reaches it like any spark (GLM-20)', () => {
    const w = world({ sparks: 2 });
    // Spark 1 is waiting on its own, far from its group.
    w.state.group[1] = 255;
    w.state.posX[1] = 600;
    w.state.posY[1] = 0;
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 620, 0, 30);
    w.run(1);
    expect(w.state.group[1]).toBe(255);
    expect(w.state.gloom.shades.foe[0]).toBe(1);
    expect(w.state.light[1]).toBeLessThan(100);
  });
});

describe('PH5.3 shades move as UI-024 shows (DEC-0136, DEC-0140)', () => {
  it('no faster than gloom.shadeSpeed, which is below a sent group’s: you can pull back', () => {
    const w = world({ sparks: 1 });
    expect(w.tuning.gloom.shadeSpeed).toBeLessThan(w.tuning.send.safeSpeed);
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 2_000, 0, 30);
    let fastest = 0;
    for (let k = 0; k < 240; k++) {
      w.step();
      const sh = w.state.gloom.shades;
      fastest = Math.max(fastest, Math.hypot(sh.vx[0] ?? 0, sh.vy[0] ?? 0));
    }
    expect(fastest).toBeLessThanOrEqual(w.tuning.gloom.shadeSpeed + 1e-3);
    expect(fastest).toBeGreaterThan(w.tuning.gloom.shadeSpeed * 0.9);
    // It came for the group.
    expect(w.state.gloom.shades.x[0]).toBeLessThan(2_000 - 0.9 * 2 * w.tuning.gloom.shadeSpeed);
  });

  it('in a duel a shade keeps near gloom.duel from its spark, pressing in and backing off', () => {
    const w = world({ sparks: 1, setup: (t) => setTuningValue(t, 'gloom.drain', 0.1) });
    swarm(w.state, 0, 0);
    shade(w.state, 0, 0, 30, 0, 30);
    const gaps: number[] = [];
    for (let k = 0; k < 120 * 20; k++) {
      w.step();
      if (k > 240) {
        const sh = w.state.gloom.shades;
        gaps.push(
          Math.hypot(
            (sh.x[0] ?? 0) - (w.state.posX[0] ?? 0),
            (sh.y[0] ?? 0) - (w.state.posY[0] ?? 0),
          ),
        );
      }
    }
    expect(Math.min(...gaps)).toBeGreaterThan(w.tuning.gloom.duel * 0.3);
    expect(Math.max(...gaps)).toBeLessThan(w.tuning.gloom.breakAt);
    // It moves: not one fixed distance.
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(w.tuning.gloom.duel * 0.3);
  });
});

/** A world whose group you fly sits beside the Gloom planet nearest home. */
function besideGloom(options: WorldOptions = {}) {
  const w = world({ swarms: true, ...options });
  w.step();
  const near = w.sim.queries.getGloomNear(0, 0, 40 * w.tuning.field.screen, createGloomList());
  expect(near.count).toBe(1);
  const p = {
    id: near.id[0] ?? 0,
    x: near.x[0] ?? 0,
    y: near.y[0] ?? 0,
    r: near.r[0] ?? 0,
    limit: near.limit[0] ?? 0,
  };
  w.step([{ t: 'debugJump', x: p.x, y: p.y + p.r + 900 }]);
  return { ...w, planet: p };
}

describe('PH5.3 small swarms roam and hunt your groups (GLM-35)', () => {
  it('the longer a group stays in one place, the likelier a swarm comes', () => {
    // No chance at first: only staying brings them.
    const setup = (t: Tuning) => {
      setTuningValue(t, 'gloom.swarmChance', 0);
      setTuningValue(t, 'gloom.stayGrow', 0.5);
      setTuningValue(t, 'gloom.swarmReach', 6);
    };
    const w = besideGloom({ setup });
    const before = w.sim.queries.getGloomNear(w.planet.x, w.planet.y, 1, createGloomList());
    const held = before.shades[0] ?? 0;
    w.run(25);
    expect(w.seen.swarms).toBe(0);
    for (let k = 0; k < 120 * 120 && w.seen.swarms === 0; k++) w.step();
    expect(w.seen.swarms).toBe(1);
    // A swarm leaves its planet: the planet holds that many fewer, and fills again from play time.
    const out = shadesOut(w.state);
    expect(out).toBeGreaterThanOrEqual(w.tuning.gloom.swarmMin);
    expect(out).toBeLessThanOrEqual(w.tuning.gloom.swarmMax);
    const after = w.sim.queries.getGloomNear(w.planet.x, w.planet.y, 1, createGloomList());
    expect(after.id[0]).toBe(w.planet.id);
    expect(after.shades[0]).toBe(held - out);
  });

  it('none from a planet farther than gloom.swarmReach, and none with the chance at 0', () => {
    const far = besideGloom({
      setup: (t) => {
        setTuningValue(t, 'gloom.swarmChance', 1);
        setTuningValue(t, 'gloom.swarmChanceMax', 1);
        setTuningValue(t, 'gloom.swarmReach', 0.5);
      },
    });
    far.run(30);
    expect(far.seen.swarms).toBe(0);
    const never = besideGloom({
      setup: (t) => {
        setTuningValue(t, 'gloom.swarmChance', 0);
        setTuningValue(t, 'gloom.stayGrow', 0);
        setTuningValue(t, 'gloom.swarmReach', 6);
      },
    });
    never.run(60);
    expect(never.seen.swarms).toBe(0);
  });

  it('small, within gloom.swarmMin to swarmMax, at most swarmEach after a group and swarmCap out', () => {
    const w = besideGloom({
      setup: (t) => {
        setTuningValue(t, 'gloom.swarmChance', 1);
        setTuningValue(t, 'gloom.swarmChanceMax', 1);
        setTuningValue(t, 'gloom.swarmReach', 6);
        setTuningValue(t, 'gloom.swarmEvery', 1);
        setTuningValue(t, 'gloom.swarmMax', 4);
        setTuningValue(t, 'gloom.swarmShare', 1);
        setTuningValue(t, 'gloom.refill', 1);
        // Shades that never go out, so swarms pile up.
        setTuningValue(t, 'gloom.drain', 0.1);
      },
    });
    let most = 0;
    for (let k = 0; k < 30 * 120; k++) {
      w.step();
      const out = Array.from(w.state.gloom.swarms.kind).filter((x) => x === SwarmKind.hunt).length;
      most = Math.max(most, out);
      expect(shadesOut(w.state)).toBeLessThanOrEqual(w.tuning.gloom.swarmCap * 4);
    }
    // One group: at most swarmEach (2) hunt it at once.
    expect(most).toBe(w.tuning.gloom.swarmEach);
  });

  it('gives up after gloom.giveUp s without a fight, goes home and its shades rejoin the ring', () => {
    const w = world({ sparks: 1 });
    const near = w.sim.queries.getGloomNear(0, 0, 40 * w.tuning.field.screen, createGloomList());
    const id = near.id[0] ?? 0;
    const limit = near.limit[0] ?? 0;
    // The planet sent 3 and holds the rest; the swarm can't reach the group in time.
    w.state.gloom.planets.set(id, { shades: limit - 3, since: 0 });
    const s = w.state.gloom.swarms;
    s.kind[0] = SwarmKind.hunt;
    s.from[0] = id;
    s.fromX[0] = near.x[0] ?? 0;
    s.fromY[0] = near.y[0] ?? 0;
    s.fromR[0] = near.r[0] ?? 0;
    s.limit[0] = limit;
    s.group[0] = 0;
    for (let i = 0; i < 3; i++)
      shade(w.state, i, 0, (near.x[0] ?? 0) + (near.r[0] ?? 0) + 20, (near.y[0] ?? 0) + i * 6);
    w.run(w.tuning.gloom.giveUp + 0.5);
    expect(s.kind[0]).toBe(SwarmKind.home);
    w.run(20);
    expect(shadesOut(w.state)).toBe(0);
    expect(s.kind[0]).toBe(SwarmKind.free);
    // Back to full (refill made up the rest meanwhile, or the three came back): no record kept.
    const g = w.state.gloom.planets.get(id);
    const now = shadesAt(g, limit, w.state.tick, w.tuning.sim.hz, w.tuning.gloom.refill);
    expect(now).toBe(limit);
  });

  it('a swarm whose group is gone hunts another near its planet, or goes home', () => {
    const w = world({ sparks: 1 });
    // Group 5 is not in use; group 0 is in reach of the swarm's planet, so it hunts that.
    swarm(w.state, 0, 5);
    shade(w.state, 0, 0, 3_000, 0, 30);
    w.step();
    expect(w.state.gloom.swarms.kind[0]).toBe(SwarmKind.hunt);
    expect(w.state.gloom.swarms.group[0]).toBe(0);
    // From a planet far beyond reach of any group, it goes home.
    const v = world({ sparks: 1 });
    swarm(v.state, 0, 5);
    v.state.gloom.swarms.fromX[0] = 40_000;
    shade(v.state, 0, 0, 3_000, 0, 30);
    v.step();
    expect(v.state.gloom.swarms.kind[0]).toBe(SwarmKind.home);
  });

  it('debugSwarm sends one at the group you fly, from the Gloom planet nearest the point', () => {
    const w = world({ sparks: 4 });
    const near = w.sim.queries.getGloomNear(0, 0, 40 * w.tuning.field.screen, createGloomList());
    const held = near.shades[0] ?? 0;
    w.step([{ t: 'debugSwarm', x: 0, y: 0 }]);
    expect(w.seen.swarms).toBe(1);
    expect(shadesOut(w.state)).toBe(Math.min(held, w.tuning.gloom.swarmMax));
    expect(w.state.gloom.swarms.group[0]).toBe(0);
  });
});

describe('PH5.3 saved, and the same every time (SIM-02, SAV-01)', () => {
  it('a world saved mid-fight carries on exactly as one that never stopped', () => {
    const w = world({ sparks: 12 });
    w.step([{ t: 'debugSwarm', x: 0, y: 0 }]);
    // Bring the swarm to the group, so they are fighting when saved.
    const sh = w.state.gloom.shades;
    for (let i = 0; i < SHADE_ROOM; i++) {
      if ((sh.swarm[i] ?? -1) < 0) continue;
      sh.x[i] = (w.state.posX[0] ?? 0) + 30 + (i % 4) * 8;
      sh.y[i] = (w.state.posY[0] ?? 0) + Math.floor(i / 4) * 8;
    }
    w.run(2);
    expect(w.sim.queries.getDuels().count).toBeGreaterThan(0);
    const save = saveFromJson(saveToJson(wholeSave(w.state, TAKE)));
    const { state, problems } = restoreSave(save, ON);
    expect(problems).toEqual([]);
    const b = createSim({
      tuning: w.tuning,
      state,
      checks: true,
      isEnabled: (n) => n !== 'healing',
    });
    for (let k = 0; k < 120 * 6; k++) {
      w.step();
      b.step([]);
    }
    expect(Array.from(state.gloom.shades.light)).toEqual(Array.from(w.state.gloom.shades.light));
    expect(Array.from(state.light)).toEqual(Array.from(w.state.light));
    expect(Array.from(state.gloom.swarms.kind)).toEqual(Array.from(w.state.gloom.swarms.kind));
  });

  it('the same seed and steps draw the same swarms and the same fights', () => {
    const setup = (t: Tuning) => {
      setTuningValue(t, 'gloom.swarmChance', 0.5);
      setTuningValue(t, 'gloom.swarmReach', 6);
    };
    const a = besideGloom({ setup });
    const b = besideGloom({ setup });
    a.run(90);
    b.run(90);
    expect(a.seen.swarmTicks.length).toBeGreaterThan(0);
    expect(b.seen.swarmTicks).toEqual(a.seen.swarmTicks);
    expect(Array.from(b.state.light)).toEqual(Array.from(a.state.light));
  });
});

describe('PH5.3 switched off and scaled (MOD-07, DEC-0079)', () => {
  it('with the Gloom off nothing hunts or fights, and the queries show no shades', () => {
    const w = world({
      sparks: 4,
      swarms: true,
      setup: (t) => {
        setTuningValue(t, 'gloom.swarmChance', 1);
        setTuningValue(t, 'gloom.swarmChanceMax', 1);
        setTuningValue(t, 'gloom.swarmReach', 40);
      },
      isEnabled: (n) => n !== 'gloom',
    });
    w.step([{ t: 'debugSwarm', x: 0, y: 0 }]);
    w.run(30);
    expect(w.seen.swarms).toBe(0);
    expect(w.sim.queries.getDuels().count).toBe(0);
    expect(Array.from(w.sim.queries.getShades().swarm).every((s) => s < 0)).toBe(true);
    expect(Array.from(w.state.light.subarray(0, 4)).every((l) => l === 100)).toBe(true);
  });

  it('shades out never pass gloom.swarmCap × gloom.swarmMax, which fits the room', () => {
    const t = createTuning();
    expect(t.gloom.swarmCap * t.gloom.swarmMax).toBeLessThanOrEqual(SHADE_ROOM);
    expect(t.gloom.swarmCap).toBeLessThanOrEqual(SWARM_ROOM);
    const spec = tuningMax(t);
    expect(spec.cap * spec.max).toBeLessThanOrEqual(SHADE_ROOM);
  });
});

/** The panel's top values for swarmCap and swarmMax: even at both the room holds them. */
function tuningMax(_t: Tuning): { cap: number; max: number } {
  return { cap: SWARM_ROOM, max: 32 };
}
