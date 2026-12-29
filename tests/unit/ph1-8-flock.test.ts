import { at } from '../support/arrays';
import { describe, expect, it } from 'vitest';
import { compareBench } from '../../scripts/bench/compare.mjs';
import { createTuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Command } from '../../src/sim';
import { createRng, hashName } from '../../src/sim/rng';
import { SpatialGrid } from '../../src/sim/spatial-grid';
import { createState, DEFAULT_SEED } from '../../src/sim/state';

describe('PH1.8 SIM-06: seeded random streams', () => {
  it('gives the same numbers for the same seed and name, from 0 up to 1', () => {
    const a = createRng(7, 'spawn');
    const b = createRng(7, 'spawn');
    for (let i = 0; i < 1000; i++) {
      const x = a.next();
      expect(b.next()).toBe(x);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('gives different numbers for another seed, name or coordinates', () => {
    const first = (rng: { next(): number }) => [rng.next(), rng.next(), rng.next()];
    const base = first(createRng(7, 'spawn'));
    expect(first(createRng(8, 'spawn'))).not.toEqual(base);
    expect(first(createRng(7, 'names'))).not.toEqual(base);
    expect(first(createRng(7, 'spawn', 1))).not.toEqual(base);
    expect(first(createRng(7, 'spawn', 0, 1))).not.toEqual(base);
  });

  it('spreads its numbers evenly', () => {
    const rng = createRng(DEFAULT_SEED, 'even');
    const bins = new Array<number>(10).fill(0);
    const samples = 20_000;
    for (let i = 0; i < samples; i++) {
      const bin = Math.floor(rng.next() * 10);
      bins[bin] = at(bins, bin) + 1;
    }
    for (const count of bins) expect(Math.abs(count - samples / 10)).toBeLessThan(samples / 50);
  });

  it('hashes names with whole numbers only (SIM-03)', () => {
    expect(hashName('spawn')).toBe(hashName('spawn'));
    expect(Number.isInteger(hashName('spawn'))).toBe(true);
    expect(hashName('spawn')).not.toBe(hashName('spawm'));
  });
});

describe('PH1.8: the spatial hash', () => {
  /** Every pair closer than `radius`, found through the grid's 3×3 cells. */
  function gridPairs(
    grid: SpatialGrid,
    x: Float32Array,
    y: Float32Array,
    n: number,
    radius: number,
  ) {
    const pairs = new Set<string>();
    for (let i = 0; i < n; i++) {
      const cx = at(grid.cellX, i);
      const cy = at(grid.cellY, i);
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          const s = grid.slot(gx, gy);
          for (let k = at(grid.start, s), end = at(grid.start, s + 1); k < end; k++) {
            const j = at(grid.order, k);
            if (j === i || grid.cellX[j] !== gx || grid.cellY[j] !== gy) continue;
            if (Math.hypot(at(x, i) - at(x, j), at(y, i) - at(y, j)) < radius)
              pairs.add(`${i}-${j}`);
          }
        }
      }
    }
    return pairs;
  }

  function bruteForcePairs(x: Float32Array, y: Float32Array, n: number, radius: number) {
    const pairs = new Set<string>();
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j && Math.hypot(at(x, i) - at(x, j), at(y, i) - at(y, j)) < radius)
          pairs.add(`${i}-${j}`);
      }
    }
    return pairs;
  }

  it('FLK-06: finds exactly the neighbours a search of every pair finds, each once', () => {
    const rng = createRng(3, 'grid-test');
    const n = 400;
    const x = new Float32Array(n);
    const y = new Float32Array(n);
    // Clumps and lone sparks, on both sides of zero and far from the origin.
    for (let i = 0; i < n; i++) {
      const far = i % 3 === 0 ? 1e6 : 0;
      x[i] = far + rng.range(-120, 120);
      y[i] = -far + rng.range(-120, 120);
    }
    const grid = new SpatialGrid(n);
    grid.build(x, y, n, 9);
    const found = gridPairs(grid, x, y, n, 9);
    expect(found).toEqual(bruteForcePairs(x, y, n, 9));
    expect(found.size).toBeGreaterThan(0);
  });

  it('sorts every spark exactly once and grows when it must', () => {
    const n = 50;
    const x = Float32Array.from({ length: n }, (_, i) => i * 3);
    const y = new Float32Array(n);
    const grid = new SpatialGrid(10);
    grid.build(x, y, n, 9);
    expect([...grid.order.subarray(0, n)].sort((a, b) => a - b)).toEqual(
      Array.from({ length: n }, (_, i) => i),
    );
  });
});

describe('PH1.8 FLK-80: a hundred sparks follow the leader', () => {
  function newSim(seed = DEFAULT_SEED) {
    const tuning = createTuning();
    const sim = createSim({ tuning, checks: true, seed });
    const run = (n: number, first: (tick: number) => Command[] = () => []) => {
      for (let i = 0; i < n; i++) sim.step(i === 0 ? first(sim.queries.getTick()) : []);
    };
    return { tuning, sim, run };
  }

  it('starts with flock.count sparks, the leader at rest at the origin', () => {
    const { sim, tuning } = newSim();
    // A new game is you and about 10 sparks (PH4.4, DEC-0110); the game is built for 4,000
    // (PERF-03), and the spark arrays have room for the sparks home makes (DEC-0122).
    expect(tuning.flock.count).toBe(10);
    expect(sim.queries.getSparkCount()).toBe(10);
    expect(sim.queries.getLeader(createLeaderSummary())).toMatchObject({ index: 0, x: 0, y: 0 });
  });

  it('SIM-06: scatters the followers from the seed, the same way every time', () => {
    const scattered = (seed: number) => {
      const state = createState({ sparks: 100, seed, startRadius: 60, startX: -30 });
      return [...state.posX.subarray(1, 6), ...state.placeShare.subarray(1, 6)];
    };
    expect(scattered(5)).toEqual(scattered(5));
    expect(scattered(5)).not.toEqual(scattered(6));
    const state = createState({ sparks: 100, seed: 5, startRadius: 60, startX: -30 });
    for (let i = 1; i < 100; i++) {
      expect(Math.hypot(at(state.posX, i) + 30, at(state.posY, i))).toBeLessThanOrEqual(60.001);
      expect(state.placeShare[i]).toBeGreaterThanOrEqual(0);
      expect(state.placeShare[i]).toBeLessThanOrEqual(1);
    }
  });

  it('SIM-02: the same seed and pushes give the same flock', () => {
    const flight = (seed: number) => {
      const { sim, run } = newSim(seed);
      run(240, (tick) => [{ t: 'thrust', tick, angle: 0.3, strength: 1 }]);
      run(240, (tick) => [{ t: 'thrust', tick, angle: 2, strength: 0.6 }]);
      return Array.from(sim.queries.getSparkArrays().posX.subarray(0, 100));
    };
    expect(flight(9)).toEqual(flight(9));
    expect(flight(9)).not.toEqual(flight(10));
  });

  it("CTL-14: the followers never change the leader's flight", () => {
    const alone = createSim({ tuning: createTuning(), state: createState() });
    const { sim, run } = newSim();
    const push = (tick: number): Command[] => [{ t: 'thrust', tick, angle: 1, strength: 0.7 }];
    run(300, push);
    for (let i = 0; i < 300; i++) alone.step(i === 0 ? push(alone.queries.getTick()) : []);
    expect(sim.queries.getLeader(createLeaderSummary())).toEqual(
      alone.queries.getLeader(createLeaderSummary()),
    );
  });
});

describe('PH1.8: the sim benchmark in CI (testing-strategy.md#performance)', () => {
  it('fails a spark count more than 15% slower than the commit before, and nothing else', () => {
    const rows = compareBench({ '300': 0.1, '1000': 0.4 }, { '300': 0.114, '1000': 0.47 }, 0.15);
    expect(rows.map((r: { over: boolean }) => r.over)).toEqual([false, true]);
    expect(compareBench({}, { '300': 9 }, 0.15)[0]).toMatchObject({ over: false });
  });
});
