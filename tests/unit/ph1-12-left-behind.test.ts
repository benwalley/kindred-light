import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim } from '../../src/sim';
import { type createState, ledLeader, LONE } from '../../src/sim/state';
import { at } from '../support/arrays';

/**
 * DEC-0078 (FLK-11, FLK-14): a spark that falls more than `group.leaveDistance` behind its
 * group's leader leaves the group, slows to a stop at `group.waitBrake` and waits there, until
 * a group comes within `group.gatherReach` of it.
 */

type State = ReturnType<typeof createState>;

/** A settled flock of 200 in empty space (no planets to pull a waiting spark about). */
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

const seconds = (sim: ReturnType<typeof createSim>, hz: number, s: number) => {
  for (let k = 0; k < Math.round(s * hz); k++) sim.step();
};

describe('DEC-0078: sparks left far behind stop and wait', () => {
  it('DEC-0078: a spark beyond leaveDistance leaves its group; one within it stays', () => {
    const { tuning, sim, state, spark } = world();
    const lx = at(state.posX, ledLeader(state));
    const ly = at(state.posY, ledLeader(state));
    const before = at(state.groups.size, 0);
    state.posX[spark] = lx - tuning.group.leaveDistance * 0.7;
    state.posY[spark] = ly;
    sim.step();
    expect(at(state.group, spark)).toBe(0);
    state.posX[spark] = at(state.posX, ledLeader(state)) - tuning.group.leaveDistance - 200;
    state.posY[spark] = at(state.posY, ledLeader(state));
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    expect(at(state.groups.size, 0)).toBe(before - 1);
  });

  it('DEC-0078 FLK-14 FLK-53: a spark left behind slows to a stop and stays where it stopped', () => {
    const { tuning, sim, state, spark } = world();
    const hz = tuning.sim.hz;
    state.posX[spark] = at(state.posX, ledLeader(state)) - tuning.group.leaveDistance - 500;
    state.posY[spark] = at(state.posY, ledLeader(state));
    state.velX[spark] = -400;
    state.velY[spark] = 0;
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    // 400 px/s at waitBrake stops within 400 / waitBrake seconds; allow a little more.
    seconds(sim, hz, 400 / tuning.group.waitBrake + 0.5);
    expect(Math.hypot(at(state.velX, spark), at(state.velY, spark))).toBeLessThan(1);
    const x = at(state.posX, spark);
    const y = at(state.posY, spark);
    seconds(sim, hz, 3);
    expect(at(state.group, spark)).toBe(LONE);
    expect(Math.hypot(at(state.posX, spark) - x, at(state.posY, spark) - y)).toBeLessThan(2);
  });

  it('DEC-0078 FLK-11 FLK-86: a waiting spark rejoins a group that comes within gatherReach of it', () => {
    const { tuning, sim, state, spark } = world();
    state.posX[spark] = at(state.posX, ledLeader(state)) - tuning.group.leaveDistance - 500;
    state.posY[spark] = at(state.posY, ledLeader(state));
    sim.step();
    expect(at(state.group, spark)).toBe(LONE);
    const before = at(state.groups.size, 0);
    // The flock comes by: the spark is now just beside your leader.
    state.posX[spark] = at(state.posX, ledLeader(state)) + 20;
    state.posY[spark] = at(state.posY, ledLeader(state));
    sim.step();
    expect(at(state.group, spark)).toBe(0);
    expect(at(state.groups.size, 0)).toBe(before + 1);
  });
});
