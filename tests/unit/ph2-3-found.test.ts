import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType } from '../../src/sim';
import { type createState, ledLeader, LONE } from '../../src/sim/state';
import { at } from '../support/arrays';

/**
 * PH2.3 (FLK-11, DEC-0093, UI-012): when a group takes back a spark that was waiting on its own,
 * Groups says so with `Gathered` (the spark, and the group in `value`), so the renderer can glint.
 */

type State = ReturnType<typeof createState>;

function world() {
  const tuning = createTuning();
  setTuningValue(tuning, 'field.firstChance', 0);
  setTuningValue(tuning, 'field.secondChance', 0);
  setTuningValue(tuning, 'field.startPlanetRadius', 0);
  const sim = createSim({ tuning, sparks: 200, seed: 3 });
  for (let k = 0; k < 240; k++) sim.step();
  const state = sim.queries.getSparkArrays() as unknown as State;
  const spark = ledLeader(state) === 5 ? 6 : 5;
  return { tuning, sim, state, spark };
}

describe('PH2.3: a waiting spark found again is announced', () => {
  it('DEC-0093: a waiting spark taken back emits Gathered once, with its group', () => {
    const { tuning, sim, state, spark } = world();
    const reader = sim.createEventReader([EventType.Gathered]);
    state.posX[spark] = at(state.posX, ledLeader(state)) - tuning.group.leaveDistance - 500;
    state.posY[spark] = at(state.posY, ledLeader(state));
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    reader.open();
    expect(reader.next()).toBe(false);
    // The flock comes by: the spark is now just beside your leader.
    state.posX[spark] = at(state.posX, ledLeader(state)) + 20;
    state.posY[spark] = at(state.posY, ledLeader(state));
    sim.step();
    expect(at(state.group, spark)).toBe(0);
    reader.open();
    expect(reader.next()).toBe(true);
    expect(reader.sparkId).toBe(spark);
    expect(reader.value).toBe(0);
    expect(reader.next()).toBe(false);
    // Once back in its group, nothing more is said about it.
    sim.step();
    reader.open();
    expect(reader.next()).toBe(false);
  });

  it('DEC-0093: a settled flock with nobody waiting emits no Gathered', () => {
    const { sim } = world();
    const reader = sim.createEventReader([EventType.Gathered]);
    for (let k = 0; k < 120; k++) {
      sim.step();
      reader.open();
      expect(reader.next()).toBe(false);
    }
  });
});

describe('PH2.3 FLK-10: a waiting spark keeps its light (DEC-0091)', () => {
  /** A small flock in empty space, one hurt spark of it sent off on its own to wait. */
  function waiting(isEnabled?: (name: string) => boolean) {
    const tuning = createTuning();
    setTuningValue(tuning, 'field.firstChance', 0);
    setTuningValue(tuning, 'field.secondChance', 0);
    setTuningValue(tuning, 'field.startPlanetRadius', 0);
    const sim = createSim({ tuning, sparks: 40, seed: 5, ...(isEnabled ? { isEnabled } : {}) });
    for (let k = 0; k < 240; k++) sim.step();
    const state = sim.queries.getSparkArrays() as unknown as State;
    const spark = ledLeader(state) === 5 ? 6 : 5;
    state.posX[spark] = at(state.posX, ledLeader(state)) - tuning.group.leaveDistance - 500;
    state.posY[spark] = at(state.posY, ledLeader(state));
    state.light[spark] = 40;
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    return { tuning, sim, state, spark };
  }

  it('FLK-10: nothing takes its light over time: five minutes on, it has just what it had', () => {
    // Healing and gathered light only ever give light; with them off, nothing may change it.
    const { tuning, sim, state, spark } = waiting((n) => n !== 'healing' && n !== 'motes');
    for (let k = 0; k < 5 * 60 * tuning.sim.hz; k++) sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    expect(at(state.light, spark)).toBe(40);
  });

  it('FLK-10 FLK-53: with every system on it never loses light, and the flock leaves it be', () => {
    const { tuning, sim, state, spark } = waiting();
    for (let k = 0; k < 60 * tuning.sim.hz; k++) {
      sim.step();
      expect(at(state.light, spark)).toBeGreaterThanOrEqual(40);
    }
    // Flocking never moved it: left alone it has drifted to a stop where it was.
    expect(at(state.group, spark)).toBe(LONE);
    expect(Math.hypot(at(state.velX, spark), at(state.velY, spark))).toBeLessThan(1);
  });
});

describe('PH2.3: debugLeave (the tuning panel’s Leave some behind)', () => {
  it('DEC-0093: leaves the count sparks of yours nearest the point, never you', () => {
    const { tuning, sim, state } = world();
    const x = at(state.posX, ledLeader(state));
    const y = at(state.posY, ledLeader(state));
    const before = at(state.groups.size, 0);
    sim.step([{ t: 'debugLeave', tick: sim.queries.getTick(), x, y, count: 8 }]);
    let lone = 0;
    for (let i = 0; i < state.sparkCount; i++) if (state.group[i] === LONE) lone++;
    expect(lone).toBe(8);
    expect(at(state.group, ledLeader(state))).toBe(0);
    expect(at(state.groups.size, 0)).toBe(before - 8);
    // At rest your flock is all round them: once their drift is up, it takes them back, each
    // announced with Gathered.
    const reader = sim.createEventReader([EventType.Gathered]);
    let found = 0;
    for (let k = 0; k < Math.round((tuning.group.scatterWait + 1) * tuning.sim.hz); k++) {
      sim.step();
      reader.open();
      while (reader.next()) found++;
    }
    expect(found).toBe(8);
    expect(at(state.groups.size, 0)).toBe(before);
  });
});
