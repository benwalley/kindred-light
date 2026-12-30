import { describe, expect, it } from 'vitest';
import { emptySpace, kicker } from '../support/space';
import { at } from '../support/arrays';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, createSim, EventType, type Command } from '../../src/sim';
import { integrate } from '../../src/sim/integrate/system';
import { gameSystems } from '../../src/sim/pipeline';
import type { SimSystem } from '../../src/sim/system';
import { createState, ledLeader, type SimState } from '../../src/sim/state';

const HZ = 120;
const RIGHT = 0;
const DOWN = Math.PI / 2;

/**
 * 100 sparks in empty space, as a new world starts. `instant`: the engine spends pushes at
 * once, so the leader reaches a speed straight away, with no thrust on (DEC-0065).
 */
function newSim(
  options: { instant?: boolean; systems?: SimSystem[]; isEnabled?: (name: string) => boolean } = {},
) {
  const tuning = emptySpace(createTuning());
  // The blend look (DEC-0047); the default is now `orbits` (DEC-0056).
  setTuningValue(tuning, 'flock.model', 1);
  const state = createState({ sparks: 100, seed: 1, startRadius: 60, startX: -30 });
  const sim = createSim({
    tuning,
    state,
    checks: true,
    systems: options.systems ?? gameSystems(),
    ...(options.isEnabled ? { isEnabled: options.isEnabled } : {}),
  });
  const toKicks = kicker(sim, tuning);
  const kicks = (first: Command[]) => ((options.instant ?? true) ? toKicks(first) : first);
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
  return { tuning, state, sim, run, push, leader };
}

function followers(state: SimState, read: (i: number) => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.sparkCount; i++) if (i !== ledLeader(state)) out.push(read(i));
  return out;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('PH1.11 FLK-60: the stream factor', () => {
  it('stays 0 at rest and grows to full after about stream.formTime of fast straight flight', () => {
    const { state, run, push } = newSim();
    run(2 * HZ);
    expect(Math.max(...followers(state, (i) => at(state.streamFactor, i)))).toBe(0);
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(2 * HZ);
    const forming = mean(followers(state, (i) => at(state.streamFactor, i)));
    expect(forming).toBeGreaterThan(0.1);
    expect(forming).toBeLessThan(0.7);
    run(4 * HZ);
    expect(Math.min(...followers(state, (i) => at(state.streamFactor, i)))).toBe(1);
  });

  it('never grows below stream.minSpeed of top speed', () => {
    const { state, run, push } = newSim();
    // About 100 px/s: under 30% of 420.
    run(1, [push(RIGHT, 1)]);
    run(8 * HZ);
    expect(Math.max(...followers(state, (i) => at(state.streamFactor, i)))).toBe(0);
  });

  it('falls back within about stream.breakTime once a spark turns faster than stream.straightTurnRate', () => {
    const { state, run, push } = newSim();
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(10 * HZ);
    // A sharp quarter turn: the front of the stream swings round faster than 0.45 rad/s.
    run(1, [push(DOWN), push(DOWN), push(DOWN), push(DOWN)]);
    const front = () => mean([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => at(state.streamFactor, i)));
    run(2 * HZ);
    expect(front()).toBeLessThan(0.5);
  });

  it('holds through a slow wide turn made of small kicks (DEC-0080)', () => {
    const { state, run, push } = newSim({ instant: false });
    run(
      1,
      Array.from({ length: 210 }, () => push(RIGHT)),
    );
    run(10 * HZ);
    // A swipe down every 0.1 s for 3 s.
    for (let k = 0; k < 30; k++) run(HZ / 10, [push(DOWN)]);
    expect(Math.min(...followers(state, (i) => at(state.streamFactor, i)))).toBe(1);
  });
});

describe('PH1.11 FLK-61, FLK-62: the stream follows the leader’s trail', () => {
  it('at full stream every follower is on the trail, further back by rank, within the width', () => {
    const { state, run, push, leader, tuning } = newSim();
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(10 * HZ);
    const l = leader();
    const st = tuning.stream;
    let lastBack = -Infinity;
    for (let i = 1; i < state.sparkCount; i++) {
      const back = l.x - at(state.posX, i);
      const side = at(state.posY, i) - l.y;
      // About where its rank puts it: stream.lead + rank × stream.spacing seconds back.
      const want = (st.lead + (i - 1) * st.spacing) * l.speed;
      expect(Math.abs(back - want)).toBeLessThan(40);
      expect(Math.abs(side)).toBeLessThan(st.width + 6);
      expect(back).toBeGreaterThan(lastBack - 20);
      lastBack = back;
    }
  });

  it('after a turn the tail is still on the path the front took, not behind the leader', () => {
    const { state, run, push, leader } = newSim();
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(10 * HZ);
    // Turn down: the leader's heading changes; the tail is still out along the old line.
    run(1, [push(DOWN), push(DOWN), push(DOWN)]);
    run(HZ / 4);
    const l = leader();
    const tail = state.sparkCount - 1;
    // The leader has gone down; the tail is still up level with the old path.
    expect(l.y - at(state.posY, tail)).toBeGreaterThan(40);
  });
});

describe('PH1.11 FLK-30 to FLK-34: the murmuration', () => {
  it('FLK-31, FLK-32: a push kicks the turn near the leader, and the turn runs on past it as a wave', () => {
    // Twins with the same seed: the shimmer is the same in both, so what differs is the push.
    const twin = () => {
      const t = newSim({ instant: false });
      // A push's direction only: the leader barely moves, so the twins stay side by side.
      (t.tuning.lead as { kick: number }).kick = 1e-6;
      return t;
    };
    const a = twin();
    const b = twin();
    a.run(3 * HZ);
    b.run(3 * HZ);
    const reach = a.tuning.murmur.swipeReach;
    const s = a.state;
    const near: number[] = [];
    const far: number[] = [];
    for (let i = 1; i < s.sparkCount; i++) {
      const d = Math.hypot(at(s.posX, i) - at(s.posX, 0), at(s.posY, i) - at(s.posY, 0));
      if (d < reach * 0.5) near.push(i);
      else if (d > reach) far.push(i);
    }
    expect(near.length).toBeGreaterThan(5);
    expect(far.length).toBeGreaterThan(5);
    const apart = (group: number[]) =>
      mean(group.map((i) => Math.abs(at(a.state.turnRate, i) - at(b.state.turnRate, i))));
    a.run(1, [a.push(DOWN)]);
    b.run(1);
    // At once: the sparks near the leader turn; those past swipeReach have not been touched.
    expect(apart(near)).toBeGreaterThan(2);
    expect(apart(far)).toBeLessThan(0.01);
    // Then their neighbours pass it on.
    a.run(HZ / 2);
    b.run(HZ / 2);
    expect(apart(far)).toBeGreaterThan(0.3);
  });

  it('FLK-33: noise keeps the flock alive at rest, the same every time (SIM-02)', () => {
    const a = newSim();
    const b = newSim();
    a.run(3 * HZ);
    b.run(3 * HZ);
    expect(mean(followers(a.state, (i) => Math.abs(at(a.state.turnRate, i))))).toBeGreaterThan(0.1);
    expect(Array.from(a.state.posX)).toEqual(Array.from(b.state.posX));
    expect(Array.from(a.state.heading)).toEqual(Array.from(b.state.heading));
  });

  it('FLK-34: swarming at rest, flowing fast, milling where it was sent', () => {
    const { state, run, push } = newSim();
    run(3 * HZ);
    expect(state.shape.swarm).toBeGreaterThan(0.9);
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(3 * HZ);
    expect(state.shape.flow).toBeGreaterThan(0.9);
    run(1, [{ t: 'send', tick: 0, x: at(state.posX, 0) + 400, y: at(state.posY, 0) }]);
    run(14 * HZ);
    expect(state.shape.mill).toBeGreaterThan(0.9);
    expect(Math.abs(state.shape.mill + state.shape.flow + state.shape.swarm - 1)).toBeLessThan(
      1e-6,
    );
  });

  it('FLK-64: counts the neighbours packed round each spark', () => {
    const { state, run } = newSim();
    run(1);
    const packed = followers(state, (i) => at(state.density, i));
    expect(Math.max(...packed)).toBeGreaterThan(0);
    expect(Math.min(...packed)).toBeGreaterThanOrEqual(0);
  });

  it('FLK-83: the murmuration never pushes a spark harder than murmur.maxAccel', () => {
    const { state, run, tuning } = newSim();
    for (let k = 0; k < 2 * HZ; k++) {
      run(1);
      for (let i = 1; i < state.sparkCount; i++) {
        expect(Math.hypot(at(state.flockX, i), at(state.flockY, i))).toBeLessThan(
          // The guarantees take off the group's mean, which can add up to the cap again.
          tuning.murmur.maxAccel * 2 + 1e-3,
        );
      }
    }
  });
});

describe('PH1.11 FLK-36, FLK-65: a hard hit disturbs the sparks round it', () => {
  it('knocks their stream factor down to stream.disturbed and kicks their turn', () => {
    // Integrate, plus one hard hit on spark 50 at a chosen step.
    let hitAt = -1;
    const hitting: SimSystem = {
      contract: integrate.contract,
      step(state, ctx) {
        integrate.step(state, ctx);
        if (ctx.tick === hitAt) ctx.emit(EventType.Contact, 50, 0, ctx.tuning.impact.soft + 50);
      },
    };
    // Without Impact: this checks the disturbance alone, not that the hit knocks spark 50 loose
    // (PH2.2, DEC-0089).
    const { state, sim, run, push, tuning } = newSim({
      systems: gameSystems({ integrate: hitting }),
      isEnabled: (name) => name !== 'impact',
    });
    run(1, [push(RIGHT), push(RIGHT), push(RIGHT)]);
    run(8 * HZ);
    expect(at(state.streamFactor, 50)).toBe(1);
    hitAt = sim.queries.getTick();
    run(2);
    expect(at(state.streamFactor, 50)).toBeLessThan(tuning.stream.disturbed + 0.05);
    // Far down the stream, untouched.
    expect(at(state.streamFactor, 99)).toBe(1);
    // And it re-forms.
    run(6 * HZ);
    expect(at(state.streamFactor, 50)).toBe(1);
  });
});

describe('PH1.11 FLK-01: the flocking model is a choice on the tuning panel', () => {
  it('flock.model 0 is crowd: no turning of its own; 1 is blend', () => {
    const crowd = newSim();
    setTuningValue(crowd.tuning, 'flock.model', 0);
    crowd.run(2 * HZ);
    expect(Math.max(...followers(crowd.state, (i) => Math.abs(at(crowd.state.turnRate, i))))).toBe(
      0,
    );
    expect(crowd.sim.halted).toBeUndefined();
    const blend = newSim();
    blend.run(2 * HZ);
    expect(
      Math.max(...followers(blend.state, (i) => Math.abs(at(blend.state.turnRate, i)))),
    ).toBeGreaterThan(0);
  });
});

describe('DEC-0046 with the flock: braking to a stop in Send', () => {
  it('the held leader stops, and its followers keep up while it brakes, then mill round it', () => {
    const { state, run, push, leader } = newSim({ instant: false });
    // Kicks that reach the top speed (DEC-0080).
    run(
      1,
      Array.from({ length: 210 }, () => push(RIGHT)),
    );
    run(HZ);
    expect(leader().speed).toBeGreaterThan(400);
    run(1, [{ t: 'mode', tick: 0, mode: 'send' }]);
    let farthest = 0;
    for (let k = 0; k < 12 * HZ; k++) {
      run(1);
      const l = leader();
      for (let i = 1; i < state.sparkCount; i++) {
        farthest = Math.max(farthest, Math.hypot(at(state.posX, i) - l.x, at(state.posY, i) - l.y));
      }
    }
    expect(leader().speed).toBeLessThan(0.5);
    // No further back than the stream it was.
    expect(farthest).toBeLessThan(700);
    expect(state.shape.mill).toBeGreaterThan(0.9);
  });
});
