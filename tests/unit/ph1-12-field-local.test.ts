import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createSim } from '../../src/sim';
import { avoidReach, createRockList, RockField } from '../../src/sim/rocks';
import type { createState } from '../../src/sim/state';
import { at } from '../support/arrays';
import { ledLeader } from '../../src/sim/state';

/**
 * DEC-0076, DEC-0077: the planets a spark checks depend only on where it is. With one box round
 * every spark (or round each group), sparks spread far apart, whether groups sent apart or
 * sparks knocked off course and left behind, filled the box with planets that every spark
 * checked several times a step, and play slowed to a crawl. Field now gives each patch of
 * sparks its own list.
 */

type State = ReturnType<typeof createState>;

/** The sim's state behind the queries. */
function stateOf(sim: ReturnType<typeof createSim>): State {
  return sim.queries.getSparkArrays() as unknown as State;
}

/** A world of 1,000 sparks with 100 split off as a second group and moved `d` px away diagonally. */
function spreadGroups(d: number) {
  const tuning = createTuning();
  const sim = createSim({ tuning, sparks: 1000, seed: 7 });
  for (let k = 0; k < 120; k++) sim.step();
  sim.step([{ t: 'split', tick: sim.queries.getTick(), group: 0, count: 100, x: 200, y: 0 }]);
  for (let k = 0; k < 60; k++) sim.step();
  const a = sim.queries.getSparkArrays();
  for (let i = 0; i < sim.queries.getSparkCount(); i++) {
    if (at(a.group, i) === 0) continue;
    a.posX[i] = at(a.posX, i) + d;
    a.posY[i] = at(a.posY, i) + d;
  }
  for (let k = 0; k < 10; k++) sim.step();
  return { tuning, sim };
}

/** A world of 1,000 sparks, one in four left behind along a line up to `d` px back. */
function leftBehind(d: number) {
  const tuning = createTuning();
  const sim = createSim({ tuning, sparks: 1000, seed: 7 });
  for (let k = 0; k < 120; k++) sim.step();
  const a = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  for (let i = 0; i < n; i += 4) {
    if (i === ledLeader(stateOf(sim))) continue;
    const back = (d * i) / n;
    a.posX[i] = at(a.posX, i) - back;
    a.posY[i] = at(a.posY, i) - back * 0.4;
  }
  sim.step();
  return { tuning, sim };
}

/** The most planets any spark checks this step. */
function mostChecked(sim: ReturnType<typeof createSim>): number {
  const s = stateOf(sim);
  let most = 0;
  for (let i = 0; i < s.sparkCount; i++) {
    most = Math.max(most, s.rocks[at(s.rockSlot, i)]?.count ?? 0);
  }
  return most;
}

describe('DEC-0077: each spark checks only the planets near it', () => {
  it('DEC-0076: groups far apart make no spark check more planets', () => {
    const near = mostChecked(spreadGroups(0).sim);
    expect(mostChecked(spreadGroups(8000).sim)).toBeLessThanOrEqual(near + 4);
    expect(mostChecked(spreadGroups(16000).sim)).toBeLessThanOrEqual(near + 4);
  });

  it('DEC-0077: sparks left far behind make no spark check more planets', () => {
    const near = mostChecked(leftBehind(0).sim);
    // One box round the flock would hold hundreds of planets at 20,000 px.
    expect(mostChecked(leftBehind(20000).sim)).toBeLessThanOrEqual(near + 6);
  });

  it("DEC-0077: every spark's list holds every planet within reach of that spark", () => {
    const { tuning, sim } = leftBehind(20000);
    const s = stateOf(sim);
    const { avoid, rock, flock } = tuning;
    const pad =
      avoidReach(avoid, flock.maxSpeed) +
      avoid.clearance +
      rock.contactMargin +
      flock.maxSpeed / tuning.sim.hz;
    const padRadii = Math.max(0, rock.pullRange - 1);
    // Gathered again round each spark alone, by a field of its own.
    const field = new RockField();
    const own = createRockList();
    let checked = 0;
    for (let i = 0; i < s.sparkCount; i += 7) {
      const x = at(s.posX, i);
      const y = at(s.posY, i);
      field.gather(s.seed, tuning.field, x, y, x, y, pad, padRadii, own);
      const list = s.rocks[at(s.rockSlot, i)];
      expect(list).toBeDefined();
      if (!list) continue;
      const ids = new Set(Array.from(list.id.subarray(0, list.count)));
      for (let k = 0; k < own.count; k++) {
        expect(ids.has(at(own.id, k))).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
