import { at } from '../support/arrays';
import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim } from '../../src/sim';
import { keepFlockingGuarantees, surfaceFade } from '../../src/sim/flocking/guarantees';
import type { FlockingModel } from '../../src/sim/flocking/model';
import { createFlocking, FLOCKING_MODELS } from '../../src/sim/flocking/system';
import { createRng } from '../../src/sim/rng';
import { gameSystems } from '../../src/sim/pipeline';
import { steeringContract } from '../../src/sim/steering/contract';
import { createState, ledLeader, type SimState } from '../../src/sim/state';
import type { SimSystem } from '../../src/sim/system';
import { emptySpace } from '../support/space';
import { contractSuite } from './harness';

/**
 * Every flocking model, inside the Flocking system, keeps FLK-20 to FLK-22 and FLK-52
 * (MOD-04). Adding a model to `FLOCKING_MODELS` runs it through these checks. The guarantees
 * are kept by the system around the model (guarantees.ts), and checked here on their own too,
 * against a model gone wrong.
 */
const implementations = Object.fromEntries(
  Object.values(FLOCKING_MODELS).map((m): [string, () => FlockingModel] => [m.id, () => m]),
);

/** Steering that does nothing, so only flocking moves the sparks. */
const still: SimSystem = {
  contract: { ...steeringContract, name: 'still', reads: ['sparkCount'], tuning: [] },
  step(state) {
    state.steerX.fill(0);
    state.steerY.fill(0);
  },
};

/**
 * 100 sparks with nothing but flocking, scattered over a disc: 60 px wide as the game starts,
 * or a tight heap, the hardest case for FLK-21.
 */
function heap(model: FlockingModel, tuning: Tuning, radius = 60) {
  // In empty space: fading near planets (FLK-22) has its own check.
  emptySpace(tuning);
  const state = createState({ sparks: 100, seed: 2, startRadius: radius, startX: 0 });
  const sim = createSim({
    tuning,
    state,
    checks: true,
    systems: gameSystems({ steering: still, flocking: createFlocking(model) }),
  });
  return { state, sim };
}

/** Group sum of the flocking accelerations over the followers. */
function followerSum(state: SimState) {
  let x = 0;
  let y = 0;
  let largest = 0;
  for (let i = 0; i < state.sparkCount; i++) {
    if (i === ledLeader(state)) continue;
    x += at(state.flockX, i);
    y += at(state.flockY, i);
    largest = Math.max(largest, Math.hypot(at(state.flockX, i), at(state.flockY, i)));
  }
  return { x, y, largest };
}

/** The largest speed of a follower against the followers' mean velocity. */
function largestRelativeSpeed(state: SimState) {
  let mx = 0;
  let my = 0;
  const n = state.sparkCount - 1;
  for (let i = 1; i < state.sparkCount; i++) {
    mx += at(state.velX, i);
    my += at(state.velY, i);
  }
  mx /= n;
  my /= n;
  let largest = 0;
  for (let i = 1; i < state.sparkCount; i++) {
    largest = Math.max(largest, Math.hypot(at(state.velX, i) - mx, at(state.velY, i) - my));
  }
  return largest;
}

contractSuite('FlockingModel', implementations, (make) => {
  it('FLK-20: flocking sums to zero over the group, and the leader gets none', () => {
    const tuning = createTuning();
    const { state, sim } = heap(make(), tuning);
    for (let k = 0; k < 240; k++) {
      sim.step();
      const sum = followerSum(state);
      expect(sum.largest).toBeGreaterThan(0);
      // Float32 storage: allow for rounding of the forces in play.
      expect(Math.abs(sum.x)).toBeLessThan(sum.largest * 1e-3 + 1e-6);
      expect(Math.abs(sum.y)).toBeLessThan(sum.largest * 1e-3 + 1e-6);
      expect(state.flockX[ledLeader(state)]).toBe(0);
      expect(state.flockY[ledLeader(state)]).toBe(0);
    }
  });

  it('FLK-20: the group’s centre is left where it was', () => {
    const tuning = createTuning();
    const { state, sim } = heap(make(), tuning);
    const centre = () => {
      let x = 0;
      let y = 0;
      for (let i = 1; i < state.sparkCount; i++) {
        x += at(state.posX, i);
        y += at(state.posY, i);
      }
      return { x: x / (state.sparkCount - 1), y: y / (state.sparkCount - 1) };
    };
    const before = centre();
    for (let k = 0; k < 600; k++) sim.step();
    const after = centre();
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.05);
  });

  it('FLK-21: flocking alone keeps every spark within maxRelativeSpeed of its group, even pushed 20× harder', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'flock.separation', tuning.flock.separation * 20);
    setTuningValue(tuning, 'flock.maxRelativeSpeed', 60);
    const { state, sim } = heap(make(), tuning, 6);
    for (let k = 0; k < 600; k++) {
      sim.step();
      expect(largestRelativeSpeed(state)).toBeLessThanOrEqual(60.01);
    }
  });

  it('FLK-52: is deterministic', () => {
    const run = () => {
      const { state, sim } = heap(make(), createTuning());
      for (let k = 0; k < 360; k++) sim.step();
      return Array.from(state.posX.subarray(0, 100));
    };
    expect(run()).toEqual(run());
  });
});

describe('FLK-20 to FLK-22: the guarantees around any model', () => {
  /** A state of followers moving every which way, with flocking of any size. */
  function scene(seed: number) {
    const state = createState({ sparks: 40, seed, startRadius: 50, startX: 0 });
    const rng = createRng(seed, 'guarantees-test');
    const ax = new Float32Array(40);
    const ay = new Float32Array(40);
    for (let i = 0; i < 40; i++) {
      state.velX[i] = rng.range(-50, 50);
      state.velY[i] = rng.range(-50, 50);
      ax[i] = rng.range(-5000, 5000);
      ay[i] = rng.range(-5000, 5000);
    }
    return { state, ax, ay };
  }

  it('FLK-22: flocking fades with time to contact, to nothing at contact', () => {
    expect(surfaceFade(Infinity, 0.15)).toBe(1);
    expect(surfaceFade(0.15, 0.15)).toBe(1);
    expect(surfaceFade(0.075, 0.15)).toBeCloseTo(0.5, 6);
    expect(surfaceFade(0, 0.15)).toBe(0);
    expect(surfaceFade(-1, 0.15)).toBe(0);
    expect(surfaceFade(0.01, 0)).toBe(1);
  });

  it('FLK-22, FLK-20: a spark at a surface gets no flocking, and the rest still sum to zero', () => {
    const { state, ax, ay } = scene(1);
    const fade = new Float32Array(40).fill(1);
    fade[3] = 0;
    fade[4] = 0.5;
    keepFlockingGuarantees(state, ax, ay, fade, 1e9, 1 / 120);
    expect(Math.abs(at(ax, 3))).toBe(0);
    expect(Math.abs(at(ay, 3))).toBe(0);
    expect(Math.abs(at(ax, 0))).toBe(0); // the leader
    let sx = 0;
    let sy = 0;
    for (let i = 1; i < 40; i++) {
      sx += at(ax, i);
      sy += at(ay, i);
    }
    expect(Math.abs(sx)).toBeLessThan(1);
    expect(Math.abs(sy)).toBeLessThan(1);
  });

  it('FLK-21: a model gone wrong still can’t push a spark past the cap against its group', () => {
    const { state, ax, ay } = scene(2);
    const fade = new Float32Array(40).fill(1);
    const dt = 1 / 120;
    keepFlockingGuarantees(state, ax, ay, fade, 60, dt);
    let mx = 0;
    let my = 0;
    for (let i = 1; i < 40; i++) {
      mx += at(state.velX, i);
      my += at(state.velY, i);
    }
    mx /= 39;
    my /= 39;
    for (let i = 1; i < 40; i++) {
      const rel = Math.hypot(at(state.velX, i) - mx, at(state.velY, i) - my);
      const next = Math.hypot(
        at(state.velX, i) + at(ax, i) * dt - mx,
        at(state.velY, i) + at(ay, i) * dt - my,
      );
      expect(next).toBeLessThanOrEqual(Math.max(60, rel) + 1e-3);
    }
  });
});
