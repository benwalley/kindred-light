import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType } from '../../src/sim';
import { LONE, type createState } from '../../src/sim/state';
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
  const spark = state.leader === 5 ? 6 : 5;
  return { tuning, sim, state, spark };
}

describe('PH2.3: a waiting spark found again is announced', () => {
  it('DEC-0093: a waiting spark taken back emits Gathered once, with its group', () => {
    const { tuning, sim, state, spark } = world();
    const reader = sim.createEventReader([EventType.Gathered]);
    state.posX[spark] = at(state.posX, state.leader) - tuning.group.leaveDistance - 500;
    state.posY[spark] = at(state.posY, state.leader);
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    reader.open();
    expect(reader.next()).toBe(false);
    // The flock comes by: the spark is now just beside your leader.
    state.posX[spark] = at(state.posX, state.leader) + 20;
    state.posY[spark] = at(state.posY, state.leader);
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

describe('PH2.3: debugLeave (the tuning panel’s Leave some behind)', () => {
  it('DEC-0093: leaves the count sparks of yours nearest the point, never you', () => {
    const { tuning, sim, state } = world();
    const x = at(state.posX, state.leader);
    const y = at(state.posY, state.leader);
    const before = at(state.groups.size, 0);
    sim.step([{ t: 'debugLeave', tick: sim.queries.getTick(), x, y, count: 8 }]);
    let lone = 0;
    for (let i = 0; i < state.sparkCount; i++) if (state.group[i] === LONE) lone++;
    expect(lone).toBe(8);
    expect(at(state.group, state.leader)).toBe(0);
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
