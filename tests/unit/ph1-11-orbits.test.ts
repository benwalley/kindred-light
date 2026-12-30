import { describe, expect, it } from 'vitest';
import { emptySpace, kicker } from '../support/space';
import { at } from '../support/arrays';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, createSim, type Command } from '../../src/sim';
import { flockRadius, plumeShape } from '../../src/sim/plume';
import { createState, type SimState } from '../../src/sim/state';

const HZ = 120;
const RIGHT = 0;

/**
 * The `orbits` look (PH1.11, DEC-0054 to DEC-0056, mockup UI-004 rev 8): `sparks` sparks in
 * empty space. Pushes are kicks: the leader is at their speed at once (DEC-0065).
 */
function newSim(sparks = 400, seed = 1) {
  const tuning = emptySpace(createTuning());
  expect(tuning.flock.model).toBe(2);
  const state = createState({ sparks, seed, startRadius: 60, startX: -30 });
  const sim = createSim({ tuning, state, checks: true });
  const kicks = kicker(sim, tuning);
  /** Steps `n` times; `first` commands go to the first step, its pushes as kicks (DEC-0065). */
  const run = (n: number, first: Command[] = []) => {
    const rest = kicks(first);
    for (let i = 0; i < n; i++) {
      const tick = sim.queries.getTick();
      sim.step(i === 0 ? rest.map((c) => ({ ...c, tick })) : []);
    }
  };
  const push = (angle: number, strength = 1): Command => ({
    t: 'thrust',
    tick: 0,
    angle,
    strength,
  });
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  const radius = flockRadius(tuning.orbit, sparks - 1);
  return { tuning, state, sim, run, push, leader, radius };
}

/** Each follower's distance along the leader's travel (+ ahead) and across it. */
function alongAcross(state: SimState, lx: number, ly: number, hx: number, hy: number) {
  const along: number[] = [];
  const across: number[] = [];
  for (let i = 1; i < state.sparkCount; i++) {
    const dx = at(state.posX, i) - lx;
    const dy = at(state.posY, i) - ly;
    along.push(dx * hx + dy * hy);
    across.push(-dx * hy + dy * hx);
  }
  return { along, across };
}

/** Kicks right `pushes` times (`KICK` each), then flies straight for `seconds`. */
function flyRight(pushes: number, seconds = 8, sparks = 400) {
  const s = newSim(sparks);
  s.run(
    1,
    Array.from({ length: pushes }, () => s.push(RIGHT)),
  );
  s.run(seconds * HZ);
  const l = s.leader();
  return { ...s, l, ...alongAcross(s.state, l.x, l.y, 1, 0) };
}

describe('PH1.11 DEC-0054: flying, the flock is a plume just behind you', () => {
  it('no spark passes the leader once it flies steadily, and the point sits just behind it', () => {
    for (const pushes of [1, 2, 3]) {
      const { along, tuning, l } = flyRight(pushes);
      const line = tuning.orbit.front + tuning.orbit.frontPerSpeed * l.speed;
      expect(Math.max(...along)).toBeLessThan(0);
      // The nearest sparks are near the no-pass line: a point, not a gap.
      expect(Math.max(...along)).toBeGreaterThan(-line - 20);
    }
  });

  it('the tail is longer the faster you fly, but capped', () => {
    const slow = flyRight(1);
    const fast = flyRight(3);
    const tail = (along: number[]) => -Math.min(...along);
    expect(tail(fast.along)).toBeGreaterThan(tail(slow.along) * 1.2);
    const o = fast.tuning.orbit;
    const shape = plumeShape(
      { of: 0, form: 1, speed: fast.l.speed, headX: 1, headY: 0, clock: 0 },
      o,
      fast.radius,
      { gap: 0, length: 0, front: 0 },
    );
    // The longest plume, plus the widest orbit at its back, stretched, plus a little lag.
    const cap = o.gap + o.gapPerSpeed * 420 + o.tail * fast.radius;
    expect(shape.length).toBeLessThan(o.tail * fast.radius);
    expect(tail(fast.along)).toBeLessThan(cap + fast.radius * 1.2);
  });

  it('flares out: wider at the back than near the point, and never a narrow stream', () => {
    const { along, across, radius } = flyRight(2, 8, 1000);
    const tail = -Math.min(...along);
    const spread = (from: number, to: number) => {
      const xs = across.filter(
        (_, k) => -(along[k] ?? 0) >= from * tail && -(along[k] ?? 0) < to * tail,
      );
      const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    };
    const front = spread(0, 0.2);
    const back = spread(0.6, 1);
    expect(back).toBeGreaterThan(front * 1.5);
    expect(back).toBeGreaterThan(radius * 0.25);
  });
});

describe('PH1.11 DEC-0054: at rest the orbits gather round you', () => {
  it('the followers circle the leader, centred on it, within the rest size', () => {
    const { run, state, leader, radius, tuning } = newSim();
    run(10 * HZ);
    const l = leader();
    let cx = 0;
    let cy = 0;
    let farthest = 0;
    for (let i = 1; i < state.sparkCount; i++) {
      cx += at(state.posX, i) - l.x;
      cy += at(state.posY, i) - l.y;
      farthest = Math.max(farthest, Math.hypot(at(state.posX, i) - l.x, at(state.posY, i) - l.y));
    }
    const n = state.sparkCount - 1;
    expect(Math.hypot(cx / n, cy / n)).toBeLessThan(radius * 0.2);
    expect(farthest).toBeLessThan(radius * tuning.orbit.restSize * 1.4);
    expect(state.plume.form).toBeLessThan(0.01);
  });

  it('the plume forms as you fly and relaxes when you stop', () => {
    const { run, push, state } = newSim();
    run(1, [push(RIGHT, 1)]);
    run(4 * HZ);
    expect(state.plume.form).toBeGreaterThan(0.9);
    run(1, [push(Math.PI, 1)]);
    run(6 * HZ);
    expect(state.plume.form).toBeLessThan(0.05);
  });
});

describe('PH1.11 DEC-0056: depth, the path and the same flock every time', () => {
  it("each spark's depth lies in -1 to 1, near and far both, for size and brightness", () => {
    const { run, state } = newSim();
    run(2 * HZ);
    const depth = Array.from(state.depth.subarray(1, state.sparkCount));
    expect(Math.min(...depth)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...depth)).toBeLessThanOrEqual(1);
    expect(Math.min(...depth)).toBeLessThan(-0.2);
    expect(Math.max(...depth)).toBeGreaterThan(0.2);
  });

  it('the follow looks leave depth at 0', () => {
    const { tuning, run, state } = newSim();
    setTuningValue(tuning, 'flock.model', 1);
    run(HZ);
    expect(Math.max(...state.depth.subarray(0, state.sparkCount).map(Math.abs))).toBe(0);
  });

  it("records the leader's path every orbit.pathStep px", () => {
    const { run, push, state, tuning } = newSim();
    run(1, [push(RIGHT, 1)]);
    run(2 * HZ);
    const { path } = state;
    const size = path.x.length;
    for (let k = 0; k < 20; k++) {
      const a = (path.head - k + size) % size;
      const b = (a - 1 + size) % size;
      const d = Math.hypot(at(path.x, a) - at(path.x, b), at(path.y, a) - at(path.y, b));
      expect(d).toBeCloseTo(tuning.orbit.pathStep, 3);
    }
  });

  it('SIM-02: the same seed and pushes give the same flock; another seed, another', () => {
    const fly = (seed: number) => {
      const s = newSim(200, seed);
      s.run(1, [s.push(0.4, 1)]);
      s.run(3 * HZ);
      return Array.from(s.state.posX.subarray(0, 200));
    };
    expect(fly(3)).toEqual(fly(3));
    expect(fly(3)).not.toEqual(fly(4));
  });
});
