import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createSim } from '../../src/sim';
import { avoidReach } from '../../src/sim/rocks';
import type { createState } from '../../src/sim/state';
import { at } from '../support/arrays';

/**
 * DEC-0076: Field gathers each group's planets round that group alone. With one box round
 * every spark, two groups far apart filled the space between them with planets that every
 * spark checked several times a step, and play slowed to a crawl as groups spread out.
 */

/** A world of 1,000 sparks with 100 split off as a second group and moved `d` px away diagonally. */
function spreadWorld(d: number) {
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

/** The sim's planet lists, one per group slot (the state behind the queries). */
function lists(sim: ReturnType<typeof createSim>) {
  return (sim.queries.getSparkArrays() as unknown as ReturnType<typeof createState>).rocks;
}

describe('DEC-0076: planets are gathered per group', () => {
  it('DEC-0076: groups far apart gather no more planets than groups side by side', () => {
    const total = (d: number) =>
      lists(spreadWorld(d).sim).reduce((sum, list) => sum + list.count, 0);
    const near = total(0);
    // One box round both groups would hold hundreds of planets at 8,000 px apart.
    expect(total(8000)).toBeLessThanOrEqual(near * 2 + 4);
    expect(total(16000)).toBeLessThanOrEqual(near * 2 + 4);
  });

  it("DEC-0076: each group's list holds only planets within reach of that group's sparks", () => {
    const { tuning, sim } = spreadWorld(8000);
    const a = sim.queries.getSparkArrays();
    const n = sim.queries.getSparkCount();
    const { avoid, rock, flock } = tuning;
    const pad =
      avoidReach(avoid, flock.maxSpeed) +
      avoid.clearance +
      rock.contactMargin +
      flock.maxSpeed / tuning.sim.hz;
    lists(sim).forEach((list, g) => {
      for (let k = 0; k < list.count; k++) {
        const r = at(list.r, k);
        const reach = r + Math.max(pad, r * (rock.pullRange - 1)) + pad;
        let nearest = Infinity;
        for (let i = 0; i < n; i++) {
          if (at(a.group, i) !== g) continue;
          const dx = at(a.posX, i) - at(list.x, k);
          const dy = at(a.posY, i) - at(list.y, k);
          nearest = Math.min(nearest, Math.hypot(dx, dy));
        }
        expect(nearest).toBeLessThanOrEqual(reach * Math.SQRT2);
      }
    });
  });
});
