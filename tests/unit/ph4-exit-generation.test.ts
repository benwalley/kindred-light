import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createBeaconList, createMoteList, createRockList, createSim } from '../../src/sim';
import { createRockSite } from '../../src/sim/crystals/sites';
import { createGlowRockList } from '../../src/sim/queries';

/**
 * PH4 exit checklist (SIM-06, GEN-01): the whole world comes from the seed. Planets and rocks,
 * motes, beacons, glowing rocks and the crystals they hide are the same for the same seed,
 * whatever order the places are looked at in, and differ for another seed. Each generator has its
 * own test (PH4.2, PH2.5, PH4.3, PH4.7); this one checks them together through the sim's queries,
 * the way the game reads them.
 */

const SEEDS = [1, 7, 20261228, 0xdeadbeef];
/** Two boxes, each 24 000 px across, far enough to hold every kind of thing a few times over. */
const BOXES: [number, number, number, number][] = [
  [-12000, -12000, 12000, 12000],
  [30000, -6000, 54000, 18000],
];

/** Everything generated in each box, one line a thing, sorted, for a world from `seed`. */
function fingerprint(seed: number, order: number[]): string[] {
  const tuning = createTuning();
  const sim = createSim({ tuning, sparks: 1, seed });
  const q = sim.queries;
  const lines: string[] = [];
  const rocks = createRockList();
  const motes = createMoteList();
  const beacons = createBeaconList();
  const glow = createGlowRockList();
  const site = createRockSite();
  for (const b of order) {
    const [x0, y0, x1, y1] = BOXES[b] ?? [0, 0, 0, 0];
    q.getRocks(x0, y0, x1, y1, 0, rocks);
    for (let k = 0; k < rocks.count; k++) {
      lines.push(`rock ${rocks.id[k]} ${rocks.x[k]} ${rocks.y[k]} ${rocks.r[k]} ${rocks.look[k]}`);
    }
    q.getMotes(x0, y0, x1, y1, 0, motes);
    for (let k = 0; k < motes.count; k++) {
      lines.push(`mote ${motes.id[k]} ${motes.x[k]} ${motes.y[k]}`);
    }
    q.getBeacons(x0, y0, x1, y1, beacons);
    for (let k = 0; k < beacons.count; k++) {
      lines.push(`beacon ${beacons.id[k]} ${beacons.x[k]} ${beacons.y[k]}`);
    }
    q.getRockSites(x0, y0, x1, y1, glow);
    for (let k = 0; k < glow.count; k++) {
      lines.push(`glow ${glow.id[k]} ${glow.x[k]} ${glow.y[k]} ${glow.r[k]} ${glow.ring[k]}`);
      q.getRockSite(glow.site[k] ?? 0, site);
      lines.push(`site ${site.id} ${site.count} ${Array.from(site.kind.subarray(0, site.count))}`);
    }
  }
  return [...new Set(lines)].sort();
}

describe('PH4 exit: generation is the same from the same seed (SIM-06, GEN-01)', () => {
  it('makes every kind of thing in the boxes looked at', () => {
    const lines = fingerprint(SEEDS[0] ?? 1, [0, 1]);
    for (const kind of ['rock', 'mote', 'beacon', 'glow', 'site']) {
      expect(lines.some((l) => l.startsWith(`${kind} `))).toBe(true);
    }
  });

  it.each(SEEDS)('seed %i: the same world twice, in either order of looking', (seed) => {
    expect(fingerprint(seed, [1, 0])).toEqual(fingerprint(seed, [0, 1]));
  });

  it('each seed makes a different world', () => {
    const worlds = SEEDS.map((s) => fingerprint(s, [0, 1]).join('\n'));
    expect(new Set(worlds).size).toBe(SEEDS.length);
  });
});
