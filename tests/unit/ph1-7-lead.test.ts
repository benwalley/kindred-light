import { describe, expect, it } from 'vitest';
import { emptySpace } from '../support/space';
import { CommandQueue } from '../../src/app/command-queue';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSwipeReading, readSwipe, swipeStrength } from '../../src/input/swipe';
import {
  clampZoom,
  createCamera,
  screenToWorldX,
  screenToWorldY,
  worldToScreenX,
  worldToScreenY,
  zoomBy,
} from '../../src/render/camera';
import { createHeadingPath, createLeaderSummary, createSim, type Command } from '../../src/sim';
import { EventType, NO_ID } from '../../src/sim/events';
import { createState } from '../../src/sim/state';

const HZ = 120;
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
/** The thrust a full push adds, px/s² (`lead.thrust`, DEC-0065). */
const PUSH = createTuning().lead.thrust;

function thrust(tick: number, angle: number, strength: number): Command {
  return { t: 'thrust', tick, angle, strength };
}

/** In empty space: planets have their own tests (PH1.10). */
function newSim() {
  const tuning = emptySpace(createTuning());
  const sim = createSim({ tuning, checks: true });
  /** Steps `n` times; `first` commands go to the first step. */
  const run = (n: number, first: (tick: number) => Command[] = () => []) => {
    for (let i = 0; i < n; i++) {
      const tick = sim.queries.getTick();
      sim.step(i === 0 ? first(tick) : []);
    }
  };
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  return { tuning, sim, run, leader };
}

describe('PH1.7 CTL-02, CTL-14: reading a swipe', () => {
  const input = createTuning().input;

  it('CTL-02: shorter than the dead zone is a tap', () => {
    const r = readSwipe(10, 0, input, createSwipeReading());
    expect(r).toMatchObject({ isTap: true, strength: 0 });
    expect(swipeStrength(15.9, input)).toBe(0);
  });

  it('CTL-14: strength grows linearly from the dead zone to full at 150 px', () => {
    // Half way between 16 and 150 px.
    expect(swipeStrength(83, input)).toBeCloseTo(0.5, 6);
    expect(swipeStrength(150, input)).toBe(1);
    expect(swipeStrength(400, input)).toBe(1);
  });

  it('CTL-14: snaps to full above 90% and never drops below 8% (DEC-0038)', () => {
    expect(swipeStrength(16, input)).toBe(0.08);
    expect(swipeStrength(16 + 0.91 * 134, input)).toBe(1);
    expect(swipeStrength(16 + 0.89 * 134, input)).toBeCloseTo(0.89, 6);
  });

  it('reads direction in screen convention: right is 0, down is π/2', () => {
    expect(readSwipe(100, 0, input, createSwipeReading()).angle).toBe(0);
    expect(readSwipe(0, 100, input, createSwipeReading()).angle).toBeCloseTo(DOWN, 12);
  });

  it('follows the tuning values live', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'input.swipeDeadZone', 30);
    expect(swipeStrength(20, tuning.input)).toBe(0);
  });
});

describe('PH1.7 CTL-14, DEC-0065: a swipe adds thrust that stays on', () => {
  it('a full push puts lead.thrust of thrust on along the swipe, and it stays on', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().burnX).toBeCloseTo(PUSH, 9);
    expect(leader().velX).toBeCloseTo(PUSH / HZ, 4);
    run(HZ);
    // A second later it is still on, and the leader has kept speeding up.
    expect(leader().burnX).toBeCloseTo(PUSH, 9);
    expect(leader().velX).toBeCloseTo(PUSH * (1 + 1 / HZ), 2);
    expect(leader().velY).toBe(0);
  });

  it('strength scales the thrust', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, DOWN, 0.5)]);
    expect(leader().burnY).toBeCloseTo(PUSH / 2, 6);
  });

  it('pushes add up: along it faster, against it less, across it turns', () => {
    const along = newSim();
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(along.leader().burnX).toBeCloseTo(2 * PUSH, 6);

    const against = newSim();
    against.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    against.run(1, (tick) => [thrust(tick, LEFT, 0.5)]);
    expect(against.leader().burnX).toBeCloseTo(PUSH / 2, 6);

    const across = newSim();
    across.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    across.run(1, (tick) => [thrust(tick, DOWN, 1)]);
    const l = across.leader();
    expect(Math.atan2(l.burnY, l.burnX)).toBeCloseTo(Math.PI / 4, 6);
    expect(Math.hypot(l.burnX, l.burnY)).toBeCloseTo(Math.SQRT2 * PUSH, 6);
  });

  it('pushes in the same step add up too', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1), thrust(tick, RIGHT, 1)]);
    expect(leader().burnX).toBeCloseTo(2 * PUSH, 6);
  });

  it('more thrust speeds the leader up faster', () => {
    const one = newSim();
    one.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    one.run(HZ);
    const three = newSim();
    three.run(1, (tick) => [
      thrust(tick, RIGHT, 1),
      thrust(tick, RIGHT, 1),
      thrust(tick, RIGHT, 1),
    ]);
    three.run(HZ);
    expect(three.leader().velX).toBeCloseTo(3 * one.leader().velX, 2);
  });

  it('holds no more than lead.maxThrust, however many pushes', () => {
    const { run, leader, tuning } = newSim();
    run(1, (tick) => Array.from({ length: 20 }, () => thrust(tick, RIGHT, 1)));
    expect(leader().burnX).toBeCloseTo(tuning.lead.maxThrust, 6);
  });

  it('speeds up to lead.topSpeed and holds it there, the thrust still on', () => {
    const { run, leader, tuning } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1), thrust(tick, RIGHT, 1)]);
    // 420 px/s at 50 px/s²: about 8.4 s.
    run(8 * HZ);
    expect(leader().speed).toBeLessThan(tuning.lead.topSpeed);
    run(2 * HZ);
    expect(leader().speed).toBeCloseTo(tuning.lead.topSpeed, 3);
    expect(leader().burnX).toBeCloseTo(2 * PUSH, 6);
  });

  it('a push against the travel, once it outweighs the thrust, slows the leader', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(4 * HZ);
    const fast = leader().velX;
    run(1, (tick) => [thrust(tick, LEFT, 1), thrust(tick, LEFT, 1)]);
    expect(leader().burnX).toBeCloseTo(-PUSH, 6);
    run(HZ);
    expect(leader().velX).toBeCloseTo(fast - PUSH * (1 + 1 / HZ), 2);
  });

  it('two equal and opposite pushes leave the leader coasting; so does a near miss', () => {
    const exact = newSim();
    exact.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    exact.run(1, (tick) => [thrust(tick, LEFT, 1)]);
    expect(exact.leader()).toMatchObject({ burnX: 0, burnY: 0 });

    // Thrust left under a third of a full push, after a push against it, is cut.
    const near = newSim();
    near.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    near.run(1, (tick) => [thrust(tick, LEFT, 0.8)]);
    expect(near.leader()).toMatchObject({ burnX: 0, burnY: 0 });

    // But a small push from none stays on.
    const small = newSim();
    small.run(1, (tick) => [thrust(tick, RIGHT, 0.1)]);
    expect(small.leader().burnX).toBeCloseTo(PUSH / 10, 6);
  });

  it('DEC-0040: no friction in space: with no thrust on, the leader keeps its speed', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, 0.7, 1)]);
    run(HZ);
    run(1, (tick) => [thrust(tick, 0.7 + Math.PI, 1)]);
    const before = leader();
    expect(before.speed).toBeGreaterThan(PUSH);
    run(HZ * 10);
    const after = leader();
    expect(after.velX).toBe(before.velX);
    expect(after.velY).toBe(before.velY);
  });

  it('lead.drag, if tuned above 0, slows a coasting leader', () => {
    const { run, leader, tuning } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(HZ);
    run(1, (tick) => [thrust(tick, LEFT, 1)]);
    const before = leader().velX;
    setTuningValue(tuning, 'lead.drag', 0.12);
    run(HZ * 5);
    expect(leader().velX).toBeCloseTo(before * (1 - 0.12 / HZ) ** (HZ * 5), 1);
  });

  it('starts at rest and stays there without pushes', () => {
    const { run, leader } = newSim();
    run(HZ);
    expect(leader()).toMatchObject({ index: 0, x: 0, y: 0, velX: 0, velY: 0, speed: 0, burnX: 0 });
  });

  it('reads lead.thrust and lead.maxThrust live', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'lead.thrust', 40);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().burnX).toBeCloseTo(40, 6);
    setTuningValue(tuning, 'lead.maxThrust', 60);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().burnX).toBeCloseTo(60, 6);
  });

  it('flock.maxSpeed holds every spark, the leader included', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'flock.maxSpeed', 300);
    run(1, (tick) => Array.from({ length: 5 }, () => thrust(tick, RIGHT, 1)));
    run(10 * HZ);
    expect(leader().speed).toBeLessThanOrEqual(300 + 1e-3);
  });

  it('says so with a Thrust event: the leader, and the strength clamped to 0..1', () => {
    const { sim, run } = newSim();
    const reader = sim.createEventReader([EventType.Thrust]);
    run(1, (tick) => [thrust(tick, RIGHT, 0.4), thrust(tick, DOWN, 3)]);
    reader.open();
    const seen: [number, number][] = [];
    while (reader.next()) seen.push([reader.sparkId, reader.value]);
    expect(seen).toEqual([
      [0, expect.closeTo(0.4, 6) as number],
      [0, 1],
    ]);
    expect(seen[0]?.[0]).not.toBe(NO_ID);
  });

  it('ignores a push with no strength or no direction', () => {
    const { sim, run, leader } = newSim();
    const reader = sim.createEventReader([EventType.Thrust]);
    run(1, (tick) => [thrust(tick, RIGHT, 0), thrust(tick, Number.NaN, 1)]);
    reader.open();
    expect(reader.next()).toBe(false);
    expect(leader().speed).toBe(0);
    expect(leader().burnX).toBe(0);
    expect(sim.halted).toBeUndefined();
  });

  it('SIM-02: the same commands give the same flight', () => {
    const play = () => {
      const { run, leader } = newSim();
      run(90, (tick) => [thrust(tick, 1.1, 0.7)]);
      run(200, (tick) => [thrust(tick, -2.5, 0.3)]);
      run(300, (tick) => [thrust(tick, 0.2, 1)]);
      return leader();
    };
    expect(play()).toEqual(play());
  });

  it('DEC-0069: a cut (a tap in Lead) turns the engine off; the leader coasts on', () => {
    const { sim, run, leader } = newSim();
    run(1, (tick) => [thrust(tick, 0.4, 1)]);
    run(HZ);
    run(1, (tick) => [{ t: 'cut', tick }]);
    const before = leader();
    expect(before).toMatchObject({ burnX: 0, burnY: 0 });
    expect(before.speed).toBeGreaterThan(PUSH);
    run(HZ * 5);
    const after = leader();
    expect(after.velX).toBe(before.velX);
    expect(after.velY).toBe(before.velY);
    expect(sim.halted).toBeUndefined();
  });

  it('DEC-0069: in the same step, a cut drops pushes before it but keeps those after', () => {
    const before = newSim();
    before.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    before.run(1, (tick) => [thrust(tick, DOWN, 1), { t: 'cut', tick }]);
    expect(before.leader()).toMatchObject({ burnX: 0, burnY: 0 });

    const after = newSim();
    after.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    after.run(1, (tick) => [{ t: 'cut', tick }, thrust(tick, DOWN, 0.5)]);
    expect(after.leader().burnX).toBeCloseTo(0, 9);
    expect(after.leader().burnY).toBeCloseTo(PUSH / 2, 9);
  });

  it('DEC-0069: a cut with no thrust on, or in Send, changes nothing', () => {
    const idle = newSim();
    const still = newSim();
    idle.run(1, (tick) => [{ t: 'cut', tick }]);
    still.run(1);
    expect(idle.leader()).toEqual(still.leader());

    const send = newSim();
    send.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    send.run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    send.run(1, (tick) => [{ t: 'cut', tick }]);
    expect(send.leader().burnX).toBe(0);
    expect(send.sim.halted).toBeUndefined();
  });

  it('switching to Send drops the thrust; Lead starts with none', () => {
    const { sim, run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    expect(leader().burnX).toBe(0);
    run(1, (tick) => [{ t: 'mode', tick, mode: 'lead' }]);
    expect(leader().burnX).toBe(0);
    expect(sim.halted).toBeUndefined();
  });

  it('the heading line follows the thrust, point by point', () => {
    const { sim, run } = newSim();
    run(1, (tick) => [thrust(tick, 0.3, 1)]);
    run(20, (tick) => [thrust(tick, 2, 0.6)]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });
});

describe('PH1.7 UI-003: the heading line is exactly where the leader flies', () => {
  it.each([
    ['after one full push', [[RIGHT, 1]]],
    [
      'after a turn at speed',
      [
        [RIGHT, 1],
        [RIGHT, 1],
        [DOWN, 0.6],
      ],
    ],
    [
      'at top speed',
      [
        [0.3, 1],
        [0.3, 1],
        [0.3, 1],
        [0.3, 1],
      ],
    ],
  ] as const)('%s', (_name, pushes) => {
    const { sim, run, tuning } = newSim();
    for (const [angle, strength] of pushes) run(30, (tick) => [thrust(tick, angle, strength)]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.count).toBe(Math.round(tuning.lead.headingHorizon * HZ));

    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });

  it('never changes the live state', () => {
    const { sim, run, leader } = newSim();
    run(100, (tick) => [thrust(tick, 0.4, 0.8)]);
    const before = leader();
    sim.queries.headingPath(createHeadingPath(4, HZ));
    expect(leader()).toEqual(before);
  });

  it('follows lead.headingHorizon, up to the room in the path', () => {
    const { sim, tuning } = newSim();
    setTuningValue(tuning, 'lead.headingHorizon', 1);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.count).toBe(HZ);
    const small = createHeadingPath(0.5, HZ);
    sim.queries.headingPath(small);
    expect(small.count).toBe(HZ / 2);
  });
});

describe('PH1.7 CTL-05: the command queue', () => {
  it('stamps waiting commands with the next tick, in order, then empties', () => {
    const queue = new CommandQueue();
    queue.push({ t: 'thrust', angle: 1, strength: 0.5 });
    queue.push({ t: 'thrust', angle: 2, strength: 1 });
    expect(queue.take(42)).toEqual([
      { t: 'thrust', tick: 42, angle: 1, strength: 0.5 },
      { t: 'thrust', tick: 42, angle: 2, strength: 1 },
    ]);
    expect(queue.size).toBe(0);
    expect(queue.take(43)).toEqual([]);
  });
});

describe('PH1.7 FLK-03, CTL-17: the camera', () => {
  const range = createTuning().camera;

  it('converts between screen and world around the screen centre, at any zoom', () => {
    const camera = { x: 500, y: -40, zoom: 1 };
    expect(screenToWorldX(camera, 195, 390)).toBe(500);
    camera.zoom = 2;
    // 100 screen px right of centre is 50 world px at 2×.
    expect(screenToWorldX(camera, 295, 390)).toBe(550);
    expect(worldToScreenX(camera, 550, 390)).toBe(295);
    expect(worldToScreenY(camera, screenToWorldY(camera, 12, 844), 844)).toBeCloseTo(12, 9);
  });

  it('zooms smoothly within camera.zoomMin and camera.zoomMax', () => {
    const camera = createCamera();
    zoomBy(camera, 1.5, range);
    expect(camera.zoom).toBe(1.5);
    zoomBy(camera, 10, range);
    expect(camera.zoom).toBe(2.2);
    zoomBy(camera, 0.001, range);
    expect(camera.zoom).toBe(0.22);
    zoomBy(camera, Number.NaN, range);
    zoomBy(camera, 0, range);
    expect(camera.zoom).toBe(0.22);
  });

  it('keeps the farthest-out end if the range is edited upside down', () => {
    expect(clampZoom(1, { zoomMin: 0.8, zoomMax: 0.5 })).toBe(0.8);
  });
});

describe('PH1.7 state', () => {
  it('MOD-09: a spark with a non-finite value halts the debug sim, naming the system', () => {
    const tuning = createTuning();
    const state = createState();
    state.velX[0] = Number.NaN;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(
      /MOD-09 finite sparks broken after load/,
    );
  });

  it('MOD-09: the leader must be a spark in use', () => {
    const tuning = createTuning();
    const state = createState();
    state.leader = 1;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(/MOD-09 leader/);
  });
});
