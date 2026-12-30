import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType, type Command } from '../../src/sim';
import { createGroupList, createLeaderSummary } from '../../src/sim/queries';
import { START_PLANET_ID } from '../../src/sim/rocks';
import { GONE, GroupKind, HELD, HomePhase, LIGHT_START } from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * PH4.4 (DEC-0119, DEC-0121, DEC-0122, mockup UI-019 rev 7): putting sparks on your first planet,
 * settling it as home, its ring, budding (OUT-02) and taking sparks off into a group.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const SPARKS = 40;

function world(setup: (t: Tuning) => void = () => undefined, isEnabled?: (n: string) => boolean) {
  const tuning = emptySpace(createTuning());
  setTuningValue(tuning, 'field.startPlanetRadius', 52);
  setup(tuning);
  const sim = createSim({
    tuning,
    sparks: SPARKS,
    seed: 9,
    checks: true,
    ...(isEnabled ? { isEnabled } : {}),
  });
  const reader = sim.createEventReader([
    EventType.PutOn,
    EventType.TakeOff,
    EventType.Landed,
    EventType.Budded,
    EventType.HomeSettled,
  ]);
  const seen: { type: number; spark: number; value: number; tick: number }[] = [];
  const step = (commands: Untimed[] = []) => {
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
    reader.open();
    while (reader.next())
      seen.push({
        type: reader.type,
        spark: reader.sparkId,
        value: reader.value,
        tick: reader.tick,
      });
  };
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  const of = (type: number) => seen.filter((e) => e.type === type);
  const arrays = () => sim.queries.getSparkArrays();
  const putOn = (count: number, group = 0) =>
    step([{ t: 'putOn', rockId: START_PLANET_ID, group, count }]);
  /** Steps until `type` has been seen `count` times in all, within `seconds`. */
  const until = (type: number, count = 1, seconds = 60) => {
    for (let k = 0; k < seconds * tuning.sim.hz && of(type).length < count; k++) step();
    expect(of(type).length).toBeGreaterThanOrEqual(count);
  };
  /** Puts `count` on and steps until home is settled. */
  const settle = (count = 1) => {
    putOn(count);
    until(EventType.Landed, count);
    until(EventType.HomeSettled);
  };
  return { tuning, sim, step, run, until, of, arrays, putOn, settle, seen };
}

describe('PH4.4 OUT-02: home, your first planet', () => {
  it('DEC-0119: one spark put on lands on the ring, and the planet settles as home', () => {
    const { tuning, sim, until, of, arrays, putOn } = world();
    putOn(1);
    const put = of(EventType.PutOn);
    expect(put).toHaveLength(1);
    const spark = put[0]?.spark ?? -1;
    expect(arrays().group[spark]).toBe(HELD);
    expect(sim.queries.getHome().landing).toHaveLength(1);
    until(EventType.Landed);
    expect(of(EventType.Landed).map((e) => e.spark)).toEqual([spark]);
    expect(sim.queries.getHome().ring).toEqual([spark]);
    expect(sim.queries.getHome().phase).toBe(HomePhase.settling);
    const landed = of(EventType.Landed)[0]?.tick ?? 0;
    until(EventType.HomeSettled);
    const took = ((of(EventType.HomeSettled)[0]?.tick ?? 0) - landed) / tuning.sim.hz;
    expect(took).toBeCloseTo(tuning.home.settleTime, 1);
    expect(sim.queries.getHome().phase).toBe(HomePhase.home);
    expect(sim.queries.inPlay(spark)).toBe(false);
  });

  it('putOn takes no more than home has room for, each spark once', () => {
    const { tuning, sim, of, putOn } = world();
    putOn(1000);
    const put = of(EventType.PutOn).map((e) => e.spark);
    expect(put).toHaveLength(tuning.home.holds);
    expect(new Set(put).size).toBe(put.length);
    // Full: another putOn takes none.
    putOn(5);
    expect(of(EventType.PutOn)).toHaveLength(tuning.home.holds);
    expect(sim.queries.getHome().landing).toHaveLength(tuning.home.holds);
  });

  it('DEC-0133: a leader goes on with the rest; the nearest left leads, and a group all gone is gone', () => {
    const { sim, of, putOn, step } = world((t) => setTuningValue(t, 'home.holds', 100));
    const leader = () => sim.queries.getLeader(createLeaderSummary()).index;
    const was = leader();
    putOn(SPARKS - 1);
    const put = of(EventType.PutOn).map((e) => e.spark);
    expect(put).toHaveLength(SPARKS - 1);
    step();
    if (put.includes(was)) expect(leader()).not.toBe(was);
    expect(leader()).toBeGreaterThanOrEqual(0);
    expect(put).not.toContain(leader());
    // The last one too: the group is empty, its slot freed, and there is none to fly.
    putOn(1);
    step();
    expect(of(EventType.PutOn)).toHaveLength(SPARKS);
    expect(sim.queries.getGroups(createGroupList()).count).toBe(0);
    expect(leader()).toBe(-1);
  });

  it('a putOn naming a free group or another planet does nothing', () => {
    const { step, of } = world();
    step([{ t: 'putOn', rockId: START_PLANET_ID, group: 5, count: 3 }]);
    step([{ t: 'putOn', rockId: 12345, group: 0, count: 3 }]);
    expect(of(EventType.PutOn)).toHaveLength(0);
  });

  it('OUT-02: home buds a spark every home.every seconds, in the spare room, up to home.holds', () => {
    const { tuning, sim, run, of, settle } = world((t) => {
      setTuningValue(t, 'home.holds', 4);
      setTuningValue(t, 'home.every', 1);
      setTuningValue(t, 'home.firstBud', 0.5);
    });
    settle(1);
    expect(sim.queries.getSparkCount()).toBe(SPARKS);
    run(0.55);
    const buds = of(EventType.Budded);
    expect(buds).toHaveLength(1);
    expect(buds[0]?.spark).toBe(SPARKS);
    expect(sim.queries.getSparkCount()).toBe(SPARKS + 1);
    run(20);
    // Three buds fill it to four; then it stops.
    expect(of(EventType.Budded)).toHaveLength(3);
    expect(sim.queries.getSparkCount()).toBe(SPARKS + 3);
    expect(sim.queries.getHome().ring).toHaveLength(tuning.home.holds);
    expect(sim.queries.getHome().buds).toHaveLength(0);
  });

  it('OUT-02: a bud takes the place of a spark that went out before the spare room', () => {
    const { sim, run, of, arrays, settle } = world((t) => {
      setTuningValue(t, 'home.firstBud', 0.5);
    });
    settle(1);
    expect(of(EventType.Budded)).toHaveLength(0);
    const a = arrays();
    const out = sim.queries.getLeader(createLeaderSummary()).index === 7 ? 8 : 7;
    a.group[out] = GONE;
    a.light[out] = 0;
    run(0.55);
    expect(of(EventType.Budded).map((e) => e.spark)).toEqual([out]);
    expect(sim.queries.getSparkCount()).toBe(SPARKS);
    expect(arrays().group[out]).toBe(HELD);
  });

  it('takeOff makes a new group going where the app says, filled to full light', () => {
    const { tuning, sim, step, run, of, arrays, settle } = world();
    settle(3);
    const ring = [...sim.queries.getHome().ring];
    step([{ t: 'takeOff', rockId: START_PLANET_ID, count: 2, into: -1, x: 100, y: -200 }]);
    const off = of(EventType.TakeOff).map((e) => e.spark);
    expect(off).toEqual([ring[2], ring[1]]);
    expect(sim.queries.getHome().ring).toEqual([ring[0]]);
    const groups = sim.queries.getGroups(createGroupList());
    let found = -1;
    for (let k = 0; k < groups.count; k++) if ((groups.id[k] ?? 0) !== 0) found = k;
    expect(found).toBeGreaterThanOrEqual(0);
    expect(groups.size[found]).toBe(2);
    expect(groups.kind[found]).toBe(GroupKind.goto);
    expect(groups.toX[found]).toBeCloseTo(100);
    expect(groups.toY[found]).toBeCloseTo(-200);
    const a = arrays();
    const { startPlanetX: cx, startPlanetY: cy, startPlanetRadius: r } = tuning.field;
    for (const i of off) {
      expect(sim.queries.inPlay(i)).toBe(true);
      expect(a.light[i]).toBe(LIGHT_START);
      expect(Math.hypot((a.posX[i] ?? 0) - cx, (a.posY[i] ?? 0) - cy)).toBeLessThan(
        r + tuning.home.ringGap + 2,
      );
    }
    run(1);
    // They fly away from the planet's surface, not into it.
    for (const i of off)
      expect(
        Math.hypot((arrays().posX[i] ?? 0) - cx, (arrays().posY[i] ?? 0) - cy),
      ).toBeGreaterThan(r);
  });

  it('takeOff into 0 joins your group', () => {
    const { sim, step, of, arrays, settle } = world();
    settle(2);
    const before = sim.queries.getGroups(createGroupList()).size[0] ?? 0;
    step([{ t: 'takeOff', rockId: START_PLANET_ID, count: 5, into: 0, x: 0, y: 0 }]);
    const off = of(EventType.TakeOff).map((e) => e.spark);
    expect(off).toHaveLength(2);
    for (const i of off) expect(arrays().group[i]).toBe(0);
    expect(sim.queries.getGroups(createGroupList()).size[0]).toBe(before + 2);
  });

  it('DEC-0122: with no sparks put on, it never settles', () => {
    const { tuning, sim, run } = world();
    run(tuning.home.settleTime + 1);
    expect(sim.queries.getHome().phase).toBe(HomePhase.empty);
  });

  it('is deterministic: the same commands give the same home and sparks', () => {
    const play = () => {
      const w = world((t) => {
        setTuningValue(t, 'home.firstBud', 0.5);
        setTuningValue(t, 'home.every', 0.7);
      });
      w.settle(4);
      w.step([{ t: 'takeOff', rockId: START_PLANET_ID, count: 2, into: -1, x: 50, y: 50 }]);
      w.run(3);
      const a = w.arrays();
      return JSON.stringify({
        home: w.sim.queries.getHome(),
        x: Array.from(a.posX.subarray(0, w.sim.queries.getSparkCount())),
        g: Array.from(a.group.subarray(0, w.sim.queries.getSparkCount())),
        seen: w.seen,
      });
    };
    expect(play()).toEqual(play());
  });

  it('MOD-07: with Home switched off, putOn and takeOff do nothing and play goes on', () => {
    const { sim, step, run, of, putOn } = world(undefined, (name) => name !== 'home');
    expect(sim.queries.getActiveSystems()).not.toContain('home');
    putOn(3);
    step([{ t: 'takeOff', rockId: START_PLANET_ID, count: 3, into: -1, x: 10, y: 10 }]);
    run(2);
    expect(of(EventType.PutOn)).toHaveLength(0);
    expect(sim.queries.getSparkCount()).toBe(SPARKS);
    expect(sim.queries.getGroups(createGroupList()).count).toBe(1);
  });
});
